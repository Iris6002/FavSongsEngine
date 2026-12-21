import fs from "node:fs";
import { GoogleGenAI } from "@google/genai";
import type { TrackEvaluation } from "../../types.js";
import type {
  AIProvider,
  ChatInput,
  ChatResult,
  EvaluateAudioInput,
  EvolveDnaInput,
  EvolveDnaResult,
  SearchQueriesInput,
  SynthesizeDnaInput,
} from "./types.js";

function parseJsonSafe<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  return JSON.parse(cleaned) as T;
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
  ],
  coach: [
    "gemini-3.8-flash",
    "gemini-3.7-flash",
    "gemini-3.5-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash-lite",
  ],
  scout: [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.5-flash",
    "gemini-3.6-flash",
    "gemini-3.8-flash",
  ],
};

const deadModels = new Set<string>();
const cooldownUntil = new Map<string, number>();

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

function isTransientError(msg: string): boolean {
  return (
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("high demand") ||
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("500") ||
    msg.includes("INTERNAL") ||
    msg.includes("overloaded") ||
    msg.includes("fetch failed") ||
    msg.includes("ETIMEDOUT")
  );
}

export class GeminiProvider implements AIProvider {
  readonly name = "Gemini";
  readonly supportsAudio = true;
  private client: GoogleGenAI;

  constructor(apiKey: string, _model?: string) {
    this.client = new GoogleGenAI({ apiKey });
  }

  private async generateWithFailover(
    role: GeminiRole,
    params: {
      contents: Parameters<GoogleGenAI["models"]["generateContent"]>[0]["contents"];
      config?: Parameters<GoogleGenAI["models"]["generateContent"]>[0]["config"];
    }
  ) {
    const chain = GEMINI_ROLE_CHAINS[role];
    const now = Date.now();
    const healthy = chain.filter(
      (m) => !deadModels.has(m) && (cooldownUntil.get(m) || 0) <= now
    );
    const cooling = chain.filter(
      (m) => !deadModels.has(m) && (cooldownUntil.get(m) || 0) > now
    );
    const candidates = [...healthy, ...cooling];

    let lastError: unknown = null;
    for (let i = 0; i < candidates.length; i++) {
      const model = candidates[i];
      try {
        const res = await this.client.models.generateContent({
          model,
          contents: params.contents,
          config: params.config,
        });
        cooldownUntil.delete(model);
        return res;
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);

        if (isAuthError(msg)) {
          throw new Error("Gemini API Key không hợp lệ hoặc không có quyền truy cập.");
        }
        if (isNotFoundError(msg)) {
          deadModels.add(model);
          continue;
        }
        if (isTransientError(msg)) {
          cooldownUntil.set(model, Date.now() + 60_000);
          if (i + 1 < candidates.length) {
            await new Promise((r) => setTimeout(r, 500));
          }
          continue;
        }
        // Unknown error: still try next fallback if available
        if (i + 1 < candidates.length) {
          continue;
        }
        throw err;
      }
    }

    const rawMsg = lastError instanceof Error ? lastError.message : String(lastError || "AI error");
    if (isTransientError(rawMsg)) {
      throw new Error(
        "Các model Gemini hiện đang quá tải tạm thời (503). Đã thử toàn bộ model dự phòng, vui lòng thử lại sau ít phút."
      );
    }
    throw lastError instanceof Error ? lastError : new Error(rawMsg);
  }

  async evaluateAudio(input: EvaluateAudioInput): Promise<TrackEvaluation> {
    const langText = input.language === "en" ? "English" : "Vietnamese";
    const prompt = `You are a strict, honest Music Taste Filter AI. Listen to the attached MP3 audio from start to finish before judging. Never guess from the title or uploader alone.

TRACK METADATA:
- Title: ${input.meta.title}
- Channel: ${input.meta.channel}
- Duration: ${input.meta.durationText} (${input.meta.durationSec}s)

USER CORE TASTE DNA:
${input.coreDna || "(No core DNA yet; judge general production cleanliness, hook speed, and vocal-beat cohesion.)"}

ACTIVE VIBE / MOOD FILTER:
${input.vibeContent || "(General / Core DNA)"}

MANDATORY RULES:
1. Analyze chronologically in sequence (Intro -> Verse/Chorus 1 -> Drop 1 -> Verse 2 -> Drop 2/Outro).
2. Apply the Veto Gate instead of averaging: if ANY section in the first 60-90 seconds triggers a hard dislike/veto from the DNA (e.g. generic hollow House Lak/Vinahouse, pasted-on vocal feel, harsh/shouty rap breaking mood, outdated cheesy melody/lyrics), pull predictedScore down to 1-3 and set vetoTriggered: true.
3. For 9-10 scores, verify there is a strong Instant Hook in the first 5-10 seconds and consistent quality to the end.
4. Write all descriptive text in ${langText}.
5. Return ONLY valid JSON matching this exact shape:
{
  "predictedScore": number (1 to 10, 0.5 steps allowed),
  "verdict": "match" | "maybe" | "veto",
  "vetoTriggered": boolean,
  "vetoReason": string (empty if false),
  "instantHook": boolean,
  "summary": string (2 concise sentences explaining why it fits or fails),
  "dnaBreakdown": {
    "melodyLyric": string,
    "beatFit": string,
    "vocalFlow": string
  },
  "segments": [
    {
      "startSec": number (integer seconds),
      "timestamp": string (e.g. "0:25"),
      "label": string (e.g. "Intro", "Verse 1", "Drop 1", "Drop 2 / Outro"),
      "note": string (concise observation of what you actually hear in the audio),
      "sentiment": "positive" | "neutral" | "veto"
    }
  ]
}`;

    const response = await this.generateWithFailover("audio", {
      contents: [
        {
          role: "user",
          parts: [fileToAudioPart(input.audioPath), { text: prompt }],
        },
      ],
      config: {
        responseMimeType: "application/json",
        temperature: 0.25,
      },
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
    const prompt = `You are a YouTube Music Scout. Generate 5 targeted YouTube search queries to find candidate tracks that match the user's Core Taste DNA and Active Vibe.

CORE TASTE DNA:
${input.coreDna || "Clean modern remix, melodic electronic, UK Garage, Jersey Club, Drill."}

ACTIVE VIBE:
${input.vibeContent}

IS EXPLORE / RESET MOOD MODE: ${input.isExplore ? "YES (branch into fresh genres/artists/styles while respecting the Veto Gate and core sensibility)" : "NO (stay tight to core preferences)"}

USER EXTRA REQUEST:
${input.userPrompt || "(None)"}

RECENTLY EVALUATED TITLES TO AVOID REPEATING:
${input.excludeTitles.slice(0, 25).join("\n") || "(None)"}

Return ONLY valid JSON:
{ "queries": ["query 1", "query 2", "query 3", "query 4", "query 5"] }`;

    const response = await this.generateWithFailover("scout", {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        temperature: 0.7,
      },
    });

    const parsed = parseJsonSafe<{ queries?: string[] }>(response.text || "{}");
    return Array.isArray(parsed.queries) ? parsed.queries.slice(0, 5) : [];
  }

  async synthesizeOnboardingDna(input: SynthesizeDnaInput): Promise<string> {
    const langText = input.language === "en" ? "English" : "Vietnamese";
    const parts: Array<ReturnType<typeof fileToAudioPart> | { text: string }> = [];

    for (const item of input.likedAudios) {
      parts.push({ text: `[LIKED REFERENCE TRACK] ${item.meta.title} (${item.meta.channel})` });
      parts.push(fileToAudioPart(item.audioPath));
    }
    for (const item of input.dislikedAudios) {
      parts.push({ text: `[DISLIKED / INSTANT-SKIP TRACK] ${item.meta.title} (${item.meta.channel})` });
      parts.push(fileToAudioPart(item.audioPath));
    }

    parts.push({
      text: `Listen carefully to every LIKED and DISLIKED audio file above. Synthesize a crisp, actionable personal Music Taste DNA profile in Markdown (${langText}).

User notes: ${input.userNotes || "(None)"}

Include these exact sections:
# Core Music Taste DNA
## 1. DNA Âm Nhạc (Thứ tự ưu tiên: Melody & Lyric -> Beat -> Vocal)
## 2. Khóa điểm 9–10 (Instant Hook & Flow)
## 3. Cổng Phủ Quyết (Veto Gate — Lỗi loại cứng trong 60–90s đầu)
## 4. Mốc đối chiếu (Calibration Anchors: Loved vs Disliked)

Be specific about actual sonic traits you heard in the audio (vocal timbre, melody contour, drum bounce, drop layering, intro pacing, language preference). Output pure Markdown only.`,
    });

    const response = await this.generateWithFailover("audio", {
      contents: [{ role: "user", parts }],
      config: { temperature: 0.35 },
    });

    return (response.text || "").trim();
  }

  async evolveDnaFromRating(input: EvolveDnaInput): Promise<EvolveDnaResult> {
    const langText = input.language === "en" ? "English" : "Vietnamese";
    const prompt = `You are maintaining the user's living Music Taste DNA markdown file.
The user just rated a track you previously evaluated.

TRACK: ${input.track.title} (${input.track.channel})
AI PREDICTED SCORE: ${input.track.evaluation.predictedScore}/10
AI SUMMARY: ${input.track.evaluation.summary}
USER ACTUAL SCORE: ${input.userScore}/10
USER NOTE: ${input.userNote || "(None)"}

CURRENT core-dna.md:
${input.coreDna}

Task:
1. Identify what new nuance or calibration rule this rating reveals (especially if userScore differs from predictedScore by >= 1.5, or if the user gave a specific reason in userNote).
2. If there is a meaningful insight or new anchor to record, set shouldUpdate: true and return the cleanly updated full core-dna.md preserving all existing sections and adding the new insight/anchor concisely.
3. Write learnedInsight in ${langText} (1-2 clear sentences).
4. Return ONLY valid JSON:
{
  "shouldUpdate": boolean,
  "learnedInsight": string,
  "updatedCoreDna": string
}`;

    const response = await this.generateWithFailover("scout", {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        temperature: 0.25,
      },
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
      .slice(0, 12)
      .map(
        (t) =>
          `- ${t.title}: AI=${t.evaluation.predictedScore}/10, User=${t.userScore ?? "unrated"}${t.userNote ? ` ("${t.userNote}")` : ""}`
      )
      .join("\n");

    const conversation = input.messages
      .slice(-12)
      .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
      .join("\n\n");

    const prompt = `You are the user's personal Music Taste Coach inside FavSongsEngine. Respond naturally in ${langText}.

CURRENT CORE TASTE DNA:
${input.coreDna || "(Empty)"}

ACTIVE VIBE:
${input.vibeContent || "(None)"}

RECENT TRACK RATINGS:
${historyLines || "(None yet)"}

CONVERSATION:
${conversation}

If the user expresses a clear new preference, dislikes a certain sound, or asks to refine their Taste DNA, propose an updated full core-dna.md in "suggestedDnaUpdate" (otherwise omit or leave empty string).
Return ONLY valid JSON:
{
  "reply": string,
  "suggestedDnaUpdate": string
}`;

    const response = await this.generateWithFailover("coach", {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        temperature: 0.5,
      },
    });

    const parsed = parseJsonSafe<ChatResult>(response.text || "{}");
    return {
      reply: parsed.reply || "",
      suggestedDnaUpdate: parsed.suggestedDnaUpdate?.trim() || undefined,
    };
  }
}
