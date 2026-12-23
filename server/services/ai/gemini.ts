import fs from "node:fs";
import { GoogleGenAI, Type } from "@google/genai";
import type {
  CalibrationAnchor,
  CoreTasteProfile,
  OpenTasteQuestion,
  TasteProfilePatch,
  TrackEvaluation,
} from "../../types.js";
import { prepareAudioForAi } from "../media.js";
import { createDefaultCoreTasteProfile, recalculateConfidence } from "../profile-v2.js";
import { recordAiError, recordAiUsage } from "../usage.js";
import type {
  AIProvider,
  BuildPlaylistDnaInput,
  ChatInput,
  ChatResult,
  EvaluateAudioInput,
  EvolveDnaInput,
  EvolveDnaResult,
  RankCandidatesInput,
  SearchQueriesInput,
  SyncPlaylistToCoreInput,
  SyncPlaylistToCoreResult,
  SynthesizeDnaInput,
  SynthesizeSignalsPatchInput,
  SynthesizeSignalsPatchResult,
} from "./types.js";

export type AiServiceErrorCode =
  | "auth"
  | "quota_rpm"
  | "quota_rpd"
  | "overloaded"
  | "aborted"
  | "unknown";

export class AiServiceError extends Error {
  readonly code: AiServiceErrorCode;
  readonly fatal: boolean;

  constructor(code: AiServiceErrorCode, message: string, fatal = false) {
    super(message);
    this.name = "AiServiceError";
    this.code = code;
    this.fatal = fatal;
  }
}

function clipText(str: string, maxChars: number): string {
  const trimmed = (str || "").trim();
  if (trimmed.length <= maxChars) return trimmed;
  return `${trimmed.slice(0, maxChars)}\n...(trimmed)`;
}

function repairTruncatedJson(input: string): string {
  const start = input.indexOf("{");
  if (start < 0) return input;
  let text = input.slice(start).trim();

  // Walk characters to track open string and bracket stack
  const stack: string[] = [];
  let inString = false;
  let escaped = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      stack.push("}");
    } else if (ch === "[") {
      stack.push("]");
    } else if (ch === "}" || ch === "]") {
      if (stack.length > 0 && stack[stack.length - 1] === ch) {
        stack.pop();
      }
    }
  }

  if (inString) {
    if (escaped) text = text.slice(0, -1);
    text += '"';
  }

  // Strip trailing dangling colon / comma / incomplete property key
  text = text.replace(/,\s*$/, "");
  text = text.replace(/:\s*$/, ": null");
  text = text.replace(/,\s*"[^"]*"\s*$/, "");

  while (stack.length > 0) {
    text += stack.pop();
  }
  return text;
}

function parseJsonSafe<T>(raw: string, fallback?: T): T {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch (firstErr) {
    try {
      return JSON.parse(repairTruncatedJson(cleaned)) as T;
    } catch {
      if (fallback !== undefined) {
        return fallback;
      }
      throw firstErr;
    }
  }
}

function fileToAudioPart(audioPath: string) {
  const bytes = fs.readFileSync(audioPath);
  return {
    inlineData: {
      mimeType: "audio/mp3",
      data: bytes.toString("base64"),
    },
  };
}

export type GeminiRole = "audio" | "coach" | "scout";

export const GEMINI_ROLE_CHAINS: Record<GeminiRole, string[]> = {
  audio: [
    "gemini-3.8-flash",
    "gemini-3.7-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
    "gemini-3-flash-preview",
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
  ],
  coach: [
    "gemini-3.8-flash",
    "gemini-3.7-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
    "gemini-3-flash-preview",
    "gemini-2.5-flash",
  ],
  scout: [
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.7-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-3-flash-preview",
    "gemini-2.5-flash-lite",
    "gemini-2.5-flash",
  ],
};

const EVALUATE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    predictedScore: { type: Type.NUMBER },
    verdict: { type: Type.STRING, enum: ["match", "maybe", "veto"] },
    vetoTriggered: { type: Type.BOOLEAN },
    vetoReason: { type: Type.STRING },
    instantHook: { type: Type.BOOLEAN },
    summary: { type: Type.STRING },
    dnaBreakdown: {
      type: Type.OBJECT,
      properties: {
        melodyLyric: { type: Type.STRING },
        beatFit: { type: Type.STRING },
        vocalFlow: { type: Type.STRING },
      },
      required: ["melodyLyric", "beatFit", "vocalFlow"],
    },
    segments: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          startSec: { type: Type.INTEGER },
          timestamp: { type: Type.STRING },
          label: { type: Type.STRING },
          note: { type: Type.STRING },
          sentiment: { type: Type.STRING, enum: ["positive", "neutral", "veto"] },
        },
        required: ["startSec", "timestamp", "label", "note", "sentiment"],
      },
    },
  },
  required: [
    "predictedScore",
    "verdict",
    "vetoTriggered",
    "vetoReason",
    "instantHook",
    "summary",
    "dnaBreakdown",
    "segments",
  ],
};

const QUERIES_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    queries: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ["queries"],
};

const RANK_CANDIDATES_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    rankedIndices: {
      type: Type.ARRAY,
      items: { type: Type.INTEGER },
    },
  },
  required: ["rankedIndices"],
};

const ONBOARDING_STRUCTURED_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    productionStyle: { type: Type.ARRAY, items: { type: Type.STRING } },
    vocalPreference: { type: Type.ARRAY, items: { type: Type.STRING } },
    artists: { type: Type.ARRAY, items: { type: Type.STRING } },
    producers: { type: Type.ARRAY, items: { type: Type.STRING } },
    subgenres: { type: Type.ARRAY, items: { type: Type.STRING } },
    extraNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
    lovedSummaries: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          sonicSummary: { type: Type.STRING },
        },
        required: ["title", "sonicSummary"],
      },
    },
    dislikedSummaries: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          sonicSummary: { type: Type.STRING },
        },
        required: ["title", "sonicSummary"],
      },
    },
    openQuestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          dimension: {
            type: Type.STRING,
            enum: ["vocalBoundary", "languages", "sonicProfile", "hardVetos"],
          },
          question: { type: Type.STRING },
          options: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ["id", "dimension", "question", "options"],
      },
    },
  },
  required: [
    "productionStyle",
    "vocalPreference",
    "artists",
    "producers",
    "subgenres",
    "extraNotes",
    "lovedSummaries",
    "dislikedSummaries",
    "openQuestions",
  ],
};

const deadModels = new Set<string>();
const cooldownUntil = new Map<string, number>();

interface DiscoveredChainsEntry {
  expiresAt: number;
  chains: Record<GeminiRole, string[]>;
}

const discoveredChainsByKey = new Map<string, DiscoveredChainsEntry>();
const discoveryInFlightByKey = new Map<string, Promise<Record<GeminiRole, string[]> | null>>();
const MODEL_DISCOVERY_TTL_MS = 30 * 60_000;

function parseGeminiVersionScore(modelId: string): number {
  const m = modelId.match(/^gemini-(\d+)(?:\.(\d+))?/i);
  if (!m) return 0;
  const major = Number(m[1]) || 0;
  const minor = Number(m[2]) || 0;
  return major * 100 + minor;
}

function isCandidateFlashModel(modelId: string): boolean {
  const id = modelId.toLowerCase();
  if (!id.startsWith("gemini-")) return false;
  if (!id.includes("flash")) return false;
  if (
    id.includes("image") ||
    id.includes("tts") ||
    id.includes("live") ||
    id.includes("native-audio") ||
    id.includes("robotics") ||
    id.includes("computer-use") ||
    id.includes("embedding") ||
    id.includes("thinking") ||
    id.includes("exp")
  ) {
    return false;
  }
  const versionScore = parseGeminiVersionScore(id);
  return versionScore >= 205; // 2.5+ only
}

function buildRoleChainsFromAvailable(availableIds: string[]): Record<GeminiRole, string[]> | null {
  const unique = Array.from(new Set(availableIds.filter(isCandidateFlashModel)));
  if (unique.length === 0) return null;

  const sortModels = (preferLite: boolean) =>
    [...unique].sort((a, b) => {
      const va = parseGeminiVersionScore(a);
      const vb = parseGeminiVersionScore(b);
      if (va !== vb) return vb - va;

      const aLite = a.includes("lite") ? 1 : 0;
      const bLite = b.includes("lite") ? 1 : 0;
      if (aLite !== bLite) {
        return preferLite ? bLite - aLite : aLite - bLite;
      }

      const aPreview = a.includes("preview") ? 1 : 0;
      const bPreview = b.includes("preview") ? 1 : 0;
      if (aPreview !== bPreview) return aPreview - bPreview;

      const aDated = /-\d{2}-\d{4}$|-\d{3}$/.test(a) ? 1 : 0;
      const bDated = /-\d{2}-\d{4}$|-\d{3}$/.test(b) ? 1 : 0;
      if (aDated !== bDated) return aDated - bDated;

      return a.localeCompare(b);
    });

  const primary = sortModels(false);
  const fast = sortModels(true);
  return {
    audio: primary,
    coach: primary,
    scout: fast,
  };
}

function isThinkingConfigError(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    (lower.includes("400") || lower.includes("invalid_argument")) &&
    (lower.includes("thinking") || lower.includes("thinkingbudget") || lower.includes("thinking_config"))
  );
}

export function getGeminiCooldowns(): Map<string, number> {
  const now = Date.now();
  for (const [m, until] of cooldownUntil.entries()) {
    if (until <= now) {
      cooldownUntil.delete(m);
    }
  }
  return new Map(cooldownUntil);
}

function isAuthError(msg: string): boolean {
  return (
    msg.includes("API_KEY_INVALID") ||
    msg.includes("PERMISSION_DENIED") ||
    msg.includes("401") ||
    msg.includes("403")
  );
}

function isNotFoundError(msg: string): boolean {
  return (
    msg.includes("404") ||
    msg.includes("NOT_FOUND") ||
    msg.includes("no longer available")
  );
}

function isQuotaError(msg: string): boolean {
  return (
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.toLowerCase().includes("quota")
  );
}

function isDailyQuotaError(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes("per day") ||
    lower.includes("per_day") ||
    lower.includes("daily") ||
    lower.includes("rpd")
  );
}

function parseRetryDelayMs(msg: string, defaultMs: number): number {
  const secMatch = msg.match(/retry(?:\s+in|\s+after|Delay["']?\s*:\s*["']?)?\s*(\d+(?:\.\d+)?)\s*s/i);
  if (secMatch) {
    const sec = Number(secMatch[1]);
    if (Number.isFinite(sec) && sec > 0) {
      return Math.min(180_000, Math.max(5_000, Math.ceil(sec * 1000)));
    }
  }
  return defaultMs;
}

function isOverloadedError(msg: string): boolean {
  return (
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("high demand") ||
    msg.includes("500") ||
    msg.includes("INTERNAL") ||
    msg.includes("overloaded") ||
    msg.includes("fetch failed") ||
    msg.includes("ETIMEDOUT")
  );
}

function runWithTimeoutAndAbort<T>(
  task: Promise<T>,
  timeoutMs: number,
  signal?: AbortSignal
): Promise<T> {
  if (signal?.aborted) {
    return Promise.reject(new AiServiceError("aborted", "Đã hủy yêu cầu.", true));
  }
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`ETIMEDOUT after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);

    const onAbort = () => {
      cleanup();
      reject(new AiServiceError("aborted", "Đã hủy yêu cầu.", true));
    };

    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    };

    signal?.addEventListener("abort", onAbort, { once: true });

    task.then(
      (val) => {
        cleanup();
        resolve(val);
      },
      (err) => {
        cleanup();
        reject(err);
      }
    );
  });
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new AiServiceError("aborted", "Đã hủy yêu cầu.", true));
  }
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new AiServiceError("aborted", "Đã hủy yêu cầu.", true));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export class GeminiProvider implements AIProvider {
  readonly name = "Gemini";
  readonly supportsAudio = true;
  private client: GoogleGenAI;
  private keyHash: string;

  constructor(apiKey: string, _model?: string) {
    this.client = new GoogleGenAI({ apiKey });
    this.keyHash = `${apiKey.slice(0, 8)}:${apiKey.slice(-4)}`;
  }

  private async resolveRoleChain(role: GeminiRole, signal?: AbortSignal): Promise<string[]> {
    const cached = discoveredChainsByKey.get(this.keyHash);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.chains[role];
    }

    let pending = discoveryInFlightByKey.get(this.keyHash);
    if (!pending) {
      pending = (async (): Promise<Record<GeminiRole, string[]> | null> => {
        try {
          const found: string[] = [];
          const listTask = (async () => {
            const pager = await this.client.models.list({ config: { pageSize: 100 } });
            for await (const m of pager) {
              const rawName = (m.name || "").replace(/^models\//i, "").trim();
              if (!rawName) continue;
              const actions = m.supportedActions;
              if (
                Array.isArray(actions) &&
                actions.length > 0 &&
                !actions.includes("generateContent")
              ) {
                continue;
              }
              found.push(rawName);
              if (found.length >= 150) break;
            }
          })();
          await runWithTimeoutAndAbort(listTask, 6_000, signal);
          const chains = buildRoleChainsFromAvailable(found);
          if (chains) {
            discoveredChainsByKey.set(this.keyHash, {
              expiresAt: Date.now() + MODEL_DISCOVERY_TTL_MS,
              chains,
            });
            return chains;
          }
        } catch {
          // Non-fatal: fall back cleanly to static GEMINI_ROLE_CHAINS
        }
        return null;
      })().finally(() => {
        discoveryInFlightByKey.delete(this.keyHash);
      });
      discoveryInFlightByKey.set(this.keyHash, pending);
    }

    const discovered = await pending;
    return discovered ? discovered[role] : GEMINI_ROLE_CHAINS[role];
  }

  private async generateWithFailover(
    role: GeminiRole,
    params: {
      contents: Parameters<GoogleGenAI["models"]["generateContent"]>[0]["contents"];
      config?: Parameters<GoogleGenAI["models"]["generateContent"]>[0]["config"];
      signal?: AbortSignal;
      timeoutMs?: number;
      audioSecondsSaved?: number;
    }
  ) {
    const chain = await this.resolveRoleChain(role, params.signal);
    const now = Date.now();
    const healthy = chain.filter(
      (m) => !deadModels.has(m) && (cooldownUntil.get(m) || 0) <= now
    );
    const cooling = chain.filter(
      (m) => !deadModels.has(m) && (cooldownUntil.get(m) || 0) > now
    );
    const candidates = [...healthy, ...cooling];
    const timeoutMs = params.timeoutMs ?? (role === "audio" ? 90_000 : 45_000);

    let lastError: unknown = null;
    let sawDailyQuota = false;
    let sawQuota = false;

    for (let i = 0; i < candidates.length; i++) {
      if (params.signal?.aborted) {
        throw new AiServiceError("aborted", "Đã hủy yêu cầu.", true);
      }
      const model = candidates[i];
      try {
        let res;
        try {
          res = await runWithTimeoutAndAbort(
            this.client.models.generateContent({
              model,
              contents: params.contents,
              config: params.config,
            }),
            timeoutMs,
            params.signal
          );
        } catch (innerErr) {
          const innerMsg = innerErr instanceof Error ? innerErr.message : String(innerErr);
          if (params.config?.thinkingConfig && isThinkingConfigError(innerMsg)) {
            const { thinkingConfig: _drop, ...fallbackConfig } = params.config;
            res = await runWithTimeoutAndAbort(
              this.client.models.generateContent({
                model,
                contents: params.contents,
                config: fallbackConfig,
              }),
              timeoutMs,
              params.signal
            );
          } else {
            throw innerErr;
          }
        }
        cooldownUntil.delete(model);
        const meta = res.usageMetadata;
        recordAiUsage({
          model,
          promptTokens: meta?.promptTokenCount,
          outputTokens: meta?.candidatesTokenCount,
          totalTokens: meta?.totalTokenCount,
          audioSecondsSaved: params.audioSecondsSaved,
        });
        return res;
      } catch (err) {
        if (err instanceof AiServiceError && err.code === "aborted") {
          throw err;
        }
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);

        if (isAuthError(msg)) {
          recordAiError("auth");
          throw new AiServiceError(
            "auth",
            "Gemini API Key không hợp lệ hoặc không có quyền truy cập.",
            true
          );
        }
        if (isNotFoundError(msg)) {
          deadModels.add(model);
          continue;
        }
        if (isQuotaError(msg)) {
          sawQuota = true;
          if (isDailyQuotaError(msg)) {
            sawDailyQuota = true;
            cooldownUntil.set(model, Date.now() + 120_000);
            recordAiError("quota_rpd");
          } else {
            const delayMs = parseRetryDelayMs(msg, 60_000);
            cooldownUntil.set(model, Date.now() + delayMs);
            recordAiError("quota_rpm");
          }
          if (i + 1 < candidates.length) {
            await sleepAbortable(350, params.signal);
          }
          continue;
        }
        if (isOverloadedError(msg)) {
          cooldownUntil.set(model, Date.now() + 60_000);
          recordAiError("overloaded");
          if (i + 1 < candidates.length) {
            await sleepAbortable(500, params.signal);
          }
          continue;
        }
        if (i + 1 < candidates.length) {
          continue;
        }
        throw err;
      }
    }

    const rawMsg = lastError instanceof Error ? lastError.message : String(lastError || "AI error");
    if (sawDailyQuota) {
      throw new AiServiceError(
        "quota_rpd",
        "API Key đã chạm giới hạn lượt dùng hôm nay (RPD) hoặc quota ngày trên các model. Vui lòng kiểm tra Usage hoặc thử lại sau.",
        true
      );
    }
    if (sawQuota || isQuotaError(rawMsg)) {
      const waitSec = Math.ceil(parseRetryDelayMs(rawMsg, 60_000) / 1000);
      throw new AiServiceError(
        "quota_rpm",
        `Đã chạm giới hạn tốc độ Gemini (429 RPM/TPM). Vui lòng đợi khoảng ${waitSec}s rồi thử lại.`,
        true
      );
    }
    if (isOverloadedError(rawMsg)) {
      throw new AiServiceError(
        "overloaded",
        "Các model Gemini hiện đang quá tải tạm thời (503). Đã thử toàn bộ model dự phòng, vui lòng thử lại sau ít phút.",
        false
      );
    }
    throw lastError instanceof Error ? lastError : new Error(rawMsg);
  }

  async evaluateAudio(input: EvaluateAudioInput): Promise<TrackEvaluation> {
    const langText = input.language === "en" ? "English" : "Vietnamese";
    const { aiAudioPath, originalSec, clippedSec } = await prepareAudioForAi(
      input.audioPath,
      input.meta.durationSec,
      "evaluate",
      input.signal
    );
    const audioSecondsSaved = Math.max(0, originalSec - clippedSec);
    const clipNote =
      clippedSec < originalSec
        ? `\nNOTE: Audio is a condensed highlight (${clippedSec}s/${originalSec}s: first 75s + mid 30s chorus/drop).`
        : "";

    const hasPlaylistVibe = Boolean(input.vibeContent?.trim());
    const sc = input.structuredCore;
    const strictLock = sc?.languages.strictLanguageLock !== false && (sc?.languages.preferred.length || 0) > 0;
    const dynamicRubric = sc
      ? `\nUSER STRUCTURED PREFERENCES (MUST DRIVE SCORING):
- Priority Weights: Melody ${sc.priorityWeights.melody}% | Beat/Production ${sc.priorityWeights.beat}% | Vocal ${sc.priorityWeights.vocal}% | Lyric ${sc.priorityWeights.lyric}%
- Music Scenes / Origins: ${sc.languages.preferred.join(", ") || "Any"} | Avoid Languages: ${sc.languages.avoid.join(", ") || "None"}
- Strict Region/Language Lock: ${
          strictLock
            ? `ON — MANDATORY HARD VETO (1.0–3.0) if the track's language/origin is clearly OUTSIDE [${sc.languages.preferred.join(", ")}]${
                sc.languages.allowLocalArtistsInEnglish
                  ? " (EXCEPTION: Vietnamese/local artists singing in English ARE allowed)"
                  : ""
              }`
            : "OFF"
        }
- Core Genres: ${sc.sonicProfile.coreGenres?.join(", ") || "Any"} | Preferred Era: ${sc.sonicProfile.eras?.join(", ") || "Any"}
- Tempo/Energy: ${sc.sonicProfile.energyRange} | Hook Speed: ${sc.sonicProfile.hookSpeed} | Vocal Gender: ${sc.sonicProfile.vocalGender || "any"}
- Vocal & Style: ${sc.sonicProfile.vocalPreference.join(", ") || "Any"}
- Hard Vetos (INSTANT 1.0–4.0 VETO if triggered): ${sc.hardVetos.join("; ") || "None"}
- Soft Dislikes (minor -0.5 to -1.5 penalty, NOT auto-veto): ${sc.softDislikes.join("; ") || "None"}`
      : "";

    const prompt = `Strict, objective Music Taste Filter AI. Listen carefully to the attached stereo MP3 before judging.

TRACK: ${input.meta.title} — ${input.meta.channel} (${input.meta.durationText})${clipNote}
${dynamicRubric}

${
  hasPlaylistVibe
    ? `PRIMARY PLAYLIST DNA (MAIN TARGET — genre, mood, tempo, vocal/beat style must match this first):
${clipText(input.vibeContent || "", 3500)}

CORE TASTE DNA (SECONDARY — use as quality baseline & global Veto Gate for hard dislikes):
${clipText(input.coreDna, 6000) || "(None)"}`
    : `CORE DNA:
${clipText(input.coreDna, 6000) || "(None; judge production, hook speed, vocal-beat cohesion.)"}`
}

STRICT SCORING RUBRIC & ADVERSARIAL SELF-CHECK:
1. Analyze chronologically (Intro -> Verse/Chorus 1 -> Drop 1 -> Drop 2/Outro) with 3-5 concise segments.
2. Veto Gate FIRST: if ANY part triggers a hard dislike/veto from Core DNA or clashes with the Playlist DNA mood/genre, set vetoTriggered: true, verdict: "veto", and predictedScore between 1.0 and 4.0.
3. Adversarial Check before giving >= 7.5: actively look for weaknesses (generic/muddy beat, slow intro, mismatched vocal, repetitive loop, wrong energy/genre). Do NOT inflate scores just to be polite.
   - 9.0–10.0: Instant hook in first 5–10s, spotless mix, 100% nailed taste & mood.
   - 7.5–8.5: Strong match with clear strengths and only minor flaws.
   - 6.5–7.0: Decent/passable fit, noticeable flaws or slightly off-vibe (verdict: "maybe").
   - <= 6.0: Weak fit, generic, or wrong vibe (verdict: "veto" or "maybe").
4. Write all descriptive text concisely in ${langText}. Return strictly valid JSON matching the schema.`;

    const response = await this.generateWithFailover("audio", {
      contents: [
        {
          role: "user",
          parts: [fileToAudioPart(aiAudioPath), { text: prompt }],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: EVALUATE_RESPONSE_SCHEMA,
        temperature: 0.2,
        maxOutputTokens: 1400,
      },
      signal: input.signal,
      timeoutMs: 90_000,
      audioSecondsSaved,
    });

    const parsed = parseJsonSafe<TrackEvaluation>(response.text || "{}");
    return {
      predictedScore: Number(parsed.predictedScore) || 5,
      verdict: parsed.verdict || (parsed.vetoTriggered ? "veto" : "maybe"),
      vetoTriggered: Boolean(parsed.vetoTriggered),
      vetoReason: parsed.vetoReason || "",
      instantHook: Boolean(parsed.instantHook),
      summary: parsed.summary || "",
      dnaBreakdown: {
        melodyLyric: parsed.dnaBreakdown?.melodyLyric || "",
        beatFit: parsed.dnaBreakdown?.beatFit || "",
        vocalFlow: parsed.dnaBreakdown?.vocalFlow || "",
      },
      segments: Array.isArray(parsed.segments) ? parsed.segments : [],
    };
  }

  async generateSearchQueries(input: SearchQueriesInput): Promise<string[]> {
    const excluded = input.excludeTitles
      .slice(0, 10)
      .map((t) => t.slice(0, 60))
      .join("\n");
    const anchors = (input.positiveAnchors || [])
      .slice(0, 6)
      .map((t) => `- ${t.slice(0, 80)}`)
      .join("\n");

    const hasPlaylistVibe = Boolean(input.vibeContent?.trim());
    const sc = input.structuredCore;
    const preferredScenes = sc?.languages.preferred || [];
    const strictLock = sc?.languages.strictLanguageLock !== false && preferredScenes.length > 0;
    const vietnameseOnly =
      strictLock &&
      preferredScenes.some((s) => /việt|viet|v-pop|vpop/i.test(s)) &&
      !preferredScenes.some((s) => /us-uk|âu mỹ|english|k-pop|j-pop|c-pop|hàn|nhật|hoa/i.test(s));

    const structuredHints = sc
      ? `\nSTRUCTURED SCOUT GUARDRAILS:
- Music Scenes / Origins: ${preferredScenes.join(", ") || "Any"} (Avoid: ${sc.languages.avoid.join(", ") || "None"})
- Strict Region Lock: ${
          strictLock
            ? `ON — EVERY query MUST strictly target [${preferredScenes.join(", ")}] music ONLY${
                sc.languages.allowLocalArtistsInEnglish
                  ? " (Vietnamese artists singing in English are fine, but NEVER pull unrelated US/Indian/global tracks)"
                  : ""
              }`
            : "OFF"
        }
- Core Genres: ${sc.sonicProfile.coreGenres?.join(", ") || "Any"} | Era: ${sc.sonicProfile.eras?.join(", ") || "Any"}
- Vocal Gender: ${sc.sonicProfile.vocalGender || "any"} | Energy: ${sc.sonicProfile.energyRange}
- Seed Artists/Producers/Sub-genres: ${[...sc.seedEntities.artists, ...sc.seedEntities.producers, ...sc.seedEntities.subgenres].slice(0, 12).join(", ") || "None"}
- Exploration Appetite: ${sc.explorationAppetite} (safe = stick tight to seed artists; balanced = 3 tight + 2 adjacent; adventurous = fresh adjacent sub-genres)`
      : "";

    const prompt = `Expert YouTube Music Scout. Generate 5 high-precision YouTube search queries that return real, high-quality tracks (NOT generic nonstop mixes, karaoke, or spam channels).${structuredHints}
${
  hasPlaylistVibe
    ? `PRIORITY: Queries MUST primarily match the Playlist DNA (genre, mood, tempo, language). Use Core DNA only as quality/veto guardrails.

PLAYLIST DNA (PRIMARY):
${clipText(input.vibeContent, 3000)}

CORE DNA (VETO & QUALITY BASELINE):
${clipText(input.coreDna, 4500) || "(None)"}`
    : `CORE DNA:
${clipText(input.coreDna, 5500) || "Clean modern music matching the user's selected scene and genres."}`
}

LOVED POSITIVE ANCHORS (mirror these real artists, producers, channels, and sonic styles):
${anchors || "(Use reference artists & seed keywords from DNA above)"}

EXPLORE MODE: ${input.isExplore ? "YES (discover adjacent fresh artists/sub-genres while strictly respecting Veto Gate & Region Lock)" : "NO (stay laser-tight to target artists, producers, and core style)"}
EXTRA REQUEST: ${input.userPrompt || "(None)"}
RECENTLY TRIED TO AVOID REPEATING:
${excluded || "(None)"}

QUERY CRAFT RULES:
- Anchor at least 3 queries on specific artist names, producers, remixers, labels, or sub-genre terms from the DNA/anchors.
${
  vietnameseOnly
    ? `- STRICT VIETNAMESE SCENE LOCK: ALL 5 queries MUST explicitly include Vietnamese artist/producer names OR Vietnamese music anchors ("nhạc Việt", "V-Pop", "Indie Việt", "R&B Việt", "Rap Việt", Vietnamese song/mood keywords). NEVER output bare generic English genre queries that return Indian/Bollywood/US pop!`
    : strictLock
    ? `- STRICT SCENE LOCK: Every query MUST include region/language/artist anchors matching [${preferredScenes.join(", ")}]. NEVER output generic unanchored keywords that drift into unrelated languages or countries.`
    : ""
}
- Avoid vague generic buzzwords that trigger YouTube spam ("best music 2025", "nonstop mix", "tiktok trending").
- Return 5 distinct, concise YouTube search strings in JSON.`;

    const response = await this.generateWithFailover("scout", {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        responseSchema: QUERIES_RESPONSE_SCHEMA,
        temperature: 0.55,
        maxOutputTokens: 400,
        thinkingConfig: { thinkingBudget: 0 },
      },
      signal: input.signal,
      timeoutMs: 45_000,
    });

    const parsed = parseJsonSafe<{ queries?: string[] }>(response.text || "{}");
    return Array.isArray(parsed.queries) ? parsed.queries.slice(0, 5) : [];
  }

  async rankCandidatesByMetadata(input: RankCandidatesInput): Promise<number[]> {
    const defaultOrder = input.candidates.map((c) => c.index);
    if (input.candidates.length <= 2) return defaultOrder;

    const sc = input.structuredCore;
    const listText = input.candidates
      .map((c) => `${c.index}: "${c.title.slice(0, 90)}" — ${c.channel.slice(0, 45)} (${c.durationText})`)
      .join("\n");

    const prompt = `Fast YouTube Music Candidate Prioritizer.
Rank ALL candidate indices below from MOST LIKELY to fit the user's taste & music scene to LEAST LIKELY.
Do NOT drop any index — return every index ordered best-first.

TARGET PROFILE:
- Music Scenes / Origins: ${sc?.languages.preferred.join(", ") || "Any"} | Strict Lock: ${sc?.languages.strictLanguageLock !== false ? "ON" : "OFF"}${
      sc?.languages.allowLocalArtistsInEnglish ? " (local Vietnamese artists singing in English allowed)" : ""
    }
- Core Genres: ${sc?.sonicProfile.coreGenres?.join(", ") || "Any"} | Era: ${sc?.sonicProfile.eras?.join(", ") || "Any"}
- Seed Artists / Producers: ${[...(sc?.seedEntities.artists || []), ...(sc?.seedEntities.producers || [])].slice(0, 12).join(", ") || "None"}
- Hard Vetos: ${sc?.hardVetos.join("; ") || "None"}
- Playlist / Prompt: ${clipText(input.vibeContent || "", 600) || "(None)"} | Extra request: ${input.userPrompt || "(None)"}

CANDIDATES:
${listText}

RANKING RULES:
1. Put tracks clearly belonging to the selected Music Scene(s), Core Genres, and Seed Artists/Producers at the VERY TOP.
2. Push tracks from unrelated languages/countries (e.g. Indian/Bollywood, unrelated US/global pop if locked to Vietnamese music) or obvious spam/compilations/hard-veto versions to the VERY BOTTOM.
3. Return JSON {"rankedIndices": number[]} containing the candidate indices.`;

    try {
      const response = await this.generateWithFailover("scout", {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          responseMimeType: "application/json",
          responseSchema: RANK_CANDIDATES_SCHEMA,
          temperature: 0.1,
          maxOutputTokens: 300,
          thinkingConfig: { thinkingBudget: 0 },
        },
        signal: input.signal,
        timeoutMs: 15_000,
      });

      const parsed = parseJsonSafe<{ rankedIndices?: number[] }>(response.text || "{}");
      if (!Array.isArray(parsed.rankedIndices)) return defaultOrder;

      const validSet = new Set(defaultOrder);
      const seen = new Set<number>();
      const ordered: number[] = [];
      for (const idx of parsed.rankedIndices) {
        if (validSet.has(idx) && !seen.has(idx)) {
          seen.add(idx);
          ordered.push(idx);
        }
      }
      for (const idx of defaultOrder) {
        if (!seen.has(idx)) ordered.push(idx);
      }
      return ordered;
    } catch {
      return defaultOrder;
    }
  }

  async synthesizeStructuredOnboarding(input: SynthesizeDnaInput): Promise<CoreTasteProfile> {
    const langText = input.language === "en" ? "English" : "Vietnamese";
    const base = createDefaultCoreTasteProfile({
      ...input.structuredInput,
      hardVetos: [
        ...(input.structuredInput?.hardVetos || []),
        ...(input.globalVetos || []),
      ],
    });

    const parts: Array<ReturnType<typeof fileToAudioPart> | { text: string }> = [];
    let totalSaved = 0;

    const formatUserReason = (tags?: string[], note?: string) => {
      const pieces: string[] = [];
      if (tags && tags.length > 0) pieces.push(`Tags: ${tags.join(", ")}`);
      if (note?.trim()) pieces.push(`Note: ${note.trim()}`);
      return pieces.length > 0 ? ` | Reason: ${pieces.join(" — ")}` : "";
    };

    for (const item of input.likedAudios) {
      const prep = await prepareAudioForAi(
        item.audioPath,
        item.meta.durationSec,
        "onboarding",
        input.signal
      );
      totalSaved += Math.max(0, prep.originalSec - prep.clippedSec);
      parts.push({
        text: `[LIKED] ${item.meta.title} (${item.meta.channel})${formatUserReason(item.tags, item.note)}`,
      });
      parts.push(fileToAudioPart(prep.aiAudioPath));
    }

    for (const item of input.dislikedAudios) {
      const prep = await prepareAudioForAi(
        item.audioPath,
        item.meta.durationSec,
        "onboarding",
        input.signal
      );
      totalSaved += Math.max(0, prep.originalSec - prep.clippedSec);
      parts.push({
        text: `[DISLIKED] ${item.meta.title} (${item.meta.channel})${formatUserReason(item.tags, item.note)}`,
      });
      parts.push(fileToAudioPart(prep.aiAudioPath));
    }

    parts.push({
      text: `Analyze the LIKED and DISLIKED audio clips above together with the user's explicit structured selections.
USER STRUCTURED SELECTIONS:
- Preferred Languages: ${base.languages.preferred.join(", ") || "Not specified"}
- Priority Weights: Melody ${base.priorityWeights.melody}%, Beat ${base.priorityWeights.beat}%, Vocal ${base.priorityWeights.vocal}%, Lyric ${base.priorityWeights.lyric}%
- Contexts: ${base.sonicProfile.contexts.join(", ") || "Not specified"} | Energy: ${base.sonicProfile.energyRange} | Hook: ${base.sonicProfile.hookSpeed}
- Hard Vetos: ${base.hardVetos.join("; ") || "None"}
- Soft Dislikes: ${base.softDislikes.join("; ") || "None"}
- Seed Artists: ${base.seedEntities.artists.join(", ") || "None"}
- Extra Notes: ${input.userNotes || "(None)"}

Extract concrete sonic traits heard in the audio and return ONLY valid JSON:
{
  "productionStyle": string[],
  "vocalPreference": string[],
  "artists": string[],
  "producers": string[],
  "subgenres": string[],
  "extraNotes": string[],
  "lovedSummaries": [{ "title": string, "sonicSummary": string }],
  "dislikedSummaries": [{ "title": string, "sonicSummary": string }],
  "openQuestions": [{ "id": string, "dimension": "vocalBoundary"|"languages"|"sonicProfile"|"hardVetos", "question": string, "options": string[] }]
}
Write all text concisely in ${langText} (short tags <= 5 words; each sonicSummary <= 1 short sentence; max 5 items per array). Include 1-2 targeted openQuestions ONLY for genuine ambiguities not yet answered.`,
    });

    const role: GeminiRole = parts.length > 1 ? "audio" : "coach";
    const response = await this.generateWithFailover(role, {
      contents: [{ role: "user", parts }],
      config: {
        responseMimeType: "application/json",
        responseSchema: ONBOARDING_STRUCTURED_SCHEMA,
        temperature: 0.3,
        maxOutputTokens: 3200,
      },
      signal: input.signal,
      timeoutMs: parts.length > 1 ? 90_000 : 45_000,
      audioSecondsSaved: totalSaved,
    });

    const parsed = parseJsonSafe<{
      productionStyle?: string[];
      vocalPreference?: string[];
      artists?: string[];
      producers?: string[];
      subgenres?: string[];
      extraNotes?: string[];
      lovedSummaries?: Array<{ title: string; sonicSummary: string }>;
      dislikedSummaries?: Array<{ title: string; sonicSummary: string }>;
      openQuestions?: OpenTasteQuestion[];
    }>(response.text || "{}", {});

    const lovedAnchors: CalibrationAnchor[] = input.likedAudios.map((item, idx) => ({
      videoId: item.meta.videoId,
      title: item.meta.title,
      channel: item.meta.channel,
      reasons: item.tags || [],
      sonicSummary: parsed.lovedSummaries?.[idx]?.sonicSummary || item.note || "",
    }));

    const dislikedAnchors: CalibrationAnchor[] = input.dislikedAudios.map((item, idx) => ({
      videoId: item.meta.videoId,
      title: item.meta.title,
      channel: item.meta.channel,
      reasons: item.tags || [],
      sonicSummary: parsed.dislikedSummaries?.[idx]?.sonicSummary || item.note || "",
    }));

    const merged = createDefaultCoreTasteProfile({
      ...base,
      sonicProfile: {
        ...base.sonicProfile,
        productionStyle: [...base.sonicProfile.productionStyle, ...(parsed.productionStyle || [])],
        vocalPreference: [...base.sonicProfile.vocalPreference, ...(parsed.vocalPreference || [])],
        extraNotes: [
          ...base.sonicProfile.extraNotes,
          ...(parsed.extraNotes || []),
          ...(input.userNotes?.trim() ? [input.userNotes.trim()] : []),
        ],
      },
      seedEntities: {
        artists: [...base.seedEntities.artists, ...(parsed.artists || [])],
        producers: [...base.seedEntities.producers, ...(parsed.producers || [])],
        subgenres: [...base.seedEntities.subgenres, ...(parsed.subgenres || [])],
      },
      calibrationAnchors: {
        loved: lovedAnchors,
        disliked: dislikedAnchors,
      },
      confidence: {
        ...base.confidence,
        openQuestions: Array.isArray(parsed.openQuestions)
          ? parsed.openQuestions.filter((q) => q?.question && Array.isArray(q.options) && q.options.length >= 2).slice(0, 3)
          : [],
      },
      changeLog: [
        {
          id: `chg_onboard_${Date.now()}`,
          at: new Date().toISOString(),
          source: "onboarding",
          summary:
            input.language === "en"
              ? `Initial Taste DNA built from ${input.likedAudios.length} liked & ${input.dislikedAudios.length} disliked tracks`
              : `Khởi tạo Hồ sơ gu từ ${input.likedAudios.length} bài thích & ${input.dislikedAudios.length} bài ghét`,
          isMajor: false,
          status: "applied",
          patch: {},
        },
      ],
    });

    return recalculateConfidence(merged, input.language);
  }

  async synthesizeSignalsPatch(
    input: SynthesizeSignalsPatchInput
  ): Promise<SynthesizeSignalsPatchResult> {
    const langText = input.language === "en" ? "English" : "Vietnamese";
    const signalLines = input.signals
      .slice(0, 10)
      .map(
        (s) =>
          `- [${s.kind}] "${s.title}" (${s.channel}) | AI=${s.predictedScore ?? "?"}/10, User=${s.userScore ?? "?"}/10${
            s.tags?.length ? ` | Tags: ${s.tags.join(", ")}` : ""
          }${s.note ? ` | Note: "${s.note}"` : ""}${
            typeof s.listenRatio === "number" ? ` | Listened: ${Math.round(s.listenRatio * 100)}%` : ""
          }`
      )
      .join("\n");

    const prompt = `You are refining a structured Music Taste DNA based on recent user listening & feedback signals.
Do NOT rewrite the whole profile. Return ONLY incremental patch fields that reflect clear, consistent patterns.

CURRENT PROFILE SUMMARY:
- Languages Preferred: ${input.profile.languages.preferred.join(", ") || "None"}
- Priority Weights: Melody ${input.profile.priorityWeights.melody}%, Beat ${input.profile.priorityWeights.beat}%, Vocal ${input.profile.priorityWeights.vocal}%, Lyric ${input.profile.priorityWeights.lyric}%
- Production: ${input.profile.sonicProfile.productionStyle.join(", ") || "None"}
- Vocals: ${input.profile.sonicProfile.vocalPreference.join(", ") || "None"}
- Hard Vetos: ${input.profile.hardVetos.join("; ") || "None"}
- Soft Dislikes: ${input.profile.softDislikes.join("; ") || "None"}
- Seed Artists: ${input.profile.seedEntities.artists.join(", ") || "None"}

RECENT SIGNALS (${input.signals.length}):
${signalLines}

Return ONLY valid JSON:
{
  "shouldUpdate": boolean,
  "summary": string,
  "patch": {
    "addArtists"?: string[],
    "addSubgenres"?: string[],
    "addProductionStyles"?: string[],
    "addVocalPreferences"?: string[],
    "addSoftDislikes"?: string[],
    "addHardVetos"?: string[],
    "sonicNotesAdd"?: string[]
  },
  "newOpenQuestions"?: [{ "id": string, "dimension": string, "question": string, "options": string[] }]
}
Write "summary" and any question in ${langText}. Focus strictly on the exact track(s) listed in RECENT SIGNALS above — NEVER invent or mix feedback from other songs. If the user likes a producer/artist but dislikes this specific arrangement, reflect that nuance accurately. Only add "addHardVetos" if user explicitly gave a very low score (<=3) or explicit veto reason.`;

    const response = await this.generateWithFailover("scout", {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        temperature: 0.25,
        maxOutputTokens: 1200,
        thinkingConfig: { thinkingBudget: 0 },
      },
      signal: input.signal,
      timeoutMs: 45_000,
    });

    const parsed = parseJsonSafe<{
      shouldUpdate?: boolean;
      summary?: string;
      patch?: TasteProfilePatch;
      newOpenQuestions?: OpenTasteQuestion[];
    }>(response.text || "{}");

    return {
      shouldUpdate: Boolean(parsed.shouldUpdate),
      summary: parsed.summary || "",
      patch: parsed.patch || {},
      newOpenQuestions: Array.isArray(parsed.newOpenQuestions)
        ? parsed.newOpenQuestions.slice(0, 1)
        : undefined,
    };
  }

  async buildPlaylistDna(input: BuildPlaylistDnaInput): Promise<string> {
    const langText = input.language === "en" ? "English" : "Vietnamese";
    const parts: Array<ReturnType<typeof fileToAudioPart> | { text: string }> = [];
    let totalSaved = 0;

    for (const item of input.referenceAudios) {
      const prep = await prepareAudioForAi(
        item.audioPath,
        item.meta.durationSec,
        "onboarding",
        input.signal
      );
      totalSaved += Math.max(0, prep.originalSec - prep.clippedSec);
      parts.push({ text: `[PLAYLIST REFERENCE TRACK] ${item.meta.title} (${item.meta.channel})` });
      parts.push(fileToAudioPart(prep.aiAudioPath));
    }

    const trackLines = (input.existingTracks || [])
      .slice(0, 12)
      .map((t) => `- ${t.title} (${t.channel})${t.summary ? `: ${t.summary}` : ""}`)
      .join("\n");

    parts.push({
      text: `Create or refine a dedicated Music Taste DNA profile in Markdown (${langText}) for a specific playlist.
PLAYLIST NAME: ${input.playlistName}
DESCRIPTION: ${input.playlistDescription || "(None)"}
USER REQUEST / EDIT INSTRUCTION: ${input.userPrompt || "(Build a crisp, accurate DNA from the references)"}

EXISTING PLAYLIST DNA:
${clipText(input.existingProfile || "", 2000) || "(Empty)"}

EXISTING TRACKS IN THIS PLAYLIST:
${trackLines || "(None)"}

USER CORE DNA (for context & global dislikes only — this playlist can have its own distinct genre/mood):
${clipText(input.coreDna, 1800) || "(None)"}

Output pure Markdown following this EXACT concise template (under 350 words, bullet points only):
# ${input.playlistName} — Playlist DNA
## 1. Thể loại & Vibe chủ đạo (Genre, Mood, Energy/BPM)
## 2. Đặc trưng âm thanh (Melody, Beat/Drop, Vocal)
## 3. Luật lọc riêng cho Playlist (Bắt buộc có vs Loại bỏ)
## 4. Nghệ sĩ / Producer & Từ khóa hạt giống (4-6 tên cụ thể để tìm đúng nhạc)
## 5. Bài mẫu đối chiếu (Anchors)`,
    });

    const role: GeminiRole = input.referenceAudios.length > 0 ? "audio" : "coach";
    const response = await this.generateWithFailover(role, {
      contents: [{ role: "user", parts }],
      config: { temperature: 0.35, maxOutputTokens: 1200 },
      signal: input.signal,
      timeoutMs: input.referenceAudios.length > 0 ? 90_000 : 45_000,
      audioSecondsSaved: totalSaved,
    });

    return (response.text || "").trim();
  }

  async syncPlaylistToCoreDna(input: SyncPlaylistToCoreInput): Promise<SyncPlaylistToCoreResult> {
    const langText = input.language === "en" ? "English" : "Vietnamese";
    const prompt = `Merge a concise sub-taste summary from a playlist into the user's master Core Music Taste DNA without bloating it or erasing existing tastes.

PLAYLIST: ${input.playlistName}
PLAYLIST DNA:
${clipText(input.playlistDna, 1800)}

CURRENT CORE DNA:
${clipText(input.coreDna, 3500) || "(Empty)"}

Task:
1. Update Core DNA cleanly so it reflects this playlist as one of the user's sub-tastes (preserving all existing sections & tastes).
2. Write a 1-sentence "summary" in ${langText} describing what was added/synced.
Return ONLY JSON: { "updatedCoreDna": string, "summary": string }`;

    const response = await this.generateWithFailover("scout", {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        temperature: 0.25,
        maxOutputTokens: 1600,
      },
      signal: input.signal,
      timeoutMs: 45_000,
    });

    const parsed = parseJsonSafe<SyncPlaylistToCoreResult>(response.text || "{}");
    return {
      updatedCoreDna: parsed.updatedCoreDna?.trim() || input.coreDna,
      summary: parsed.summary || "",
    };
  }

  async evolveDnaFromRating(input: EvolveDnaInput): Promise<EvolveDnaResult> {
    const langText = input.language === "en" ? "English" : "Vietnamese";
    const prompt = `Maintain the user's Music Taste DNA markdown.
TRACK: ${input.track.title} (${input.track.channel})
AI: ${input.track.evaluation.predictedScore}/10 — ${input.track.evaluation.summary}
USER: ${input.userScore}/10 | Note: ${input.userNote || "(None)"}

CURRENT core-dna.md:
${clipText(input.coreDna, 3500)}

If this reveals a new nuance/calibration rule, set shouldUpdate: true and return the updated full core-dna.md preserving sections. Write learnedInsight in ${langText} (1-2 sentences).
Return ONLY JSON: { "shouldUpdate": boolean, "learnedInsight": string, "updatedCoreDna": string }`;

    const response = await this.generateWithFailover("scout", {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        temperature: 0.25,
        maxOutputTokens: 1500,
      },
      signal: input.signal,
      timeoutMs: 45_000,
    });

    const parsed = parseJsonSafe<EvolveDnaResult>(response.text || "{}");
    return {
      shouldUpdate: Boolean(parsed.shouldUpdate),
      learnedInsight: parsed.learnedInsight || "",
      updatedCoreDna: parsed.updatedCoreDna || input.coreDna,
    };
  }

  async chat(input: ChatInput): Promise<ChatResult> {
    const langText = input.language === "en" ? "English" : "Vietnamese";
    const historyLines = input.recentHistory
      .slice(0, 8)
      .map(
        (t) =>
          `- ${t.title}: AI=${t.evaluation.predictedScore}/10, User=${t.userScore ?? "unrated"}${t.userNote ? ` ("${t.userNote}")` : ""}`
      )
      .join("\n");

    const conversation = input.messages
      .slice(-8)
      .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
      .join("\n\n");

    const prompt = `Music Taste Coach. Respond naturally in ${langText}.

CORE DNA:
${clipText(input.coreDna, 3500) || "(Empty)"}

ACTIVE VIBE:
${clipText(input.vibeContent || "", 1500) || "(None)"}

RECENT RATINGS:
${historyLines || "(None yet)"}

CONVERSATION:
${conversation}

If the user states a clear new preference/dislike or asks to refine Taste DNA, put updated full core-dna.md in "suggestedDnaUpdate" (else "").
Return ONLY JSON: { "reply": string, "suggestedDnaUpdate": string }`;

    const response = await this.generateWithFailover("coach", {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        temperature: 0.5,
        maxOutputTokens: 1200,
      },
      signal: input.signal,
      timeoutMs: 45_000,
    });

    const parsed = parseJsonSafe<ChatResult>(response.text || "{}");
    return {
      reply: parsed.reply || "",
      suggestedDnaUpdate: parsed.suggestedDnaUpdate?.trim() || undefined,
    };
  }
}
