import type { CoreTasteProfile, TrackEvaluation } from "../../types.js";
import { createDefaultCoreTasteProfile, recalculateConfidence } from "../profile-v2.js";
import { recordAiUsage } from "../usage.js";
import type {
  AIProvider,
  BuildPlaylistDnaInput,
  ChatInput,
  ChatResult,
  EvaluateAudioInput,
  EvolveDnaInput,
  EvolveDnaResult,
  SearchQueriesInput,
  SyncPlaylistToCoreInput,
  SyncPlaylistToCoreResult,
  SynthesizeDnaInput,
  SynthesizeSignalsPatchInput,
  SynthesizeSignalsPatchResult,
} from "./types.js";

function clipText(str: string, maxChars: number): string {
  const trimmed = (str || "").trim();
  if (trimmed.length <= maxChars) return trimmed;
  return `${trimmed.slice(0, maxChars)}\n...(trimmed)`;
}

export class OpenAICompatProvider implements AIProvider {
  readonly name = "OpenAI-Compatible";
  readonly supportsAudio = false;
  private baseUrl: string;
  private apiKey: string;
  private model: string;

  constructor(baseUrl: string, apiKey: string, model: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.apiKey = apiKey;
    this.model = model;
  }

  private async complete(prompt: string, jsonMode = false, signal?: AbortSignal): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45_000);
    const onExternalAbort = () => controller.abort();
    signal?.addEventListener("abort", onExternalAbort, { once: true });

    try {
      const res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: this.model,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.4,
          ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
        }),
      });
      if (!res.ok) {
        throw new Error(`OpenAI-compatible API error (${res.status}): ${await res.text()}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          total_tokens?: number;
        };
      };
      recordAiUsage({
        model: this.model,
        promptTokens: data.usage?.prompt_tokens,
        outputTokens: data.usage?.completion_tokens,
        totalTokens: data.usage?.total_tokens,
      });
      return data.choices?.[0]?.message?.content?.trim() || "";
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onExternalAbort);
    }
  }

  async evaluateAudio(_input: EvaluateAudioInput): Promise<TrackEvaluation> {
    throw new Error(
      "This AI provider does not support direct audio listening. Please switch to Gemini API in Settings so the engine can actually hear the track."
    );
  }

  async synthesizeOnboardingDna(_input: SynthesizeDnaInput): Promise<string> {
    throw new Error(
      "Audio-based onboarding requires Gemini API. You can still paste an existing Taste DNA markdown profile directly."
    );
  }

  async synthesizeStructuredOnboarding(input: SynthesizeDnaInput): Promise<CoreTasteProfile> {
    if (input.likedAudios.length > 0 || input.dislikedAudios.length > 0) {
      throw new Error(
        "Audio-based onboarding requires Gemini API. Remove audio tracks or switch to Gemini in Settings."
      );
    }
    const profile = createDefaultCoreTasteProfile({
      ...input.structuredInput,
      hardVetos: [
        ...(input.structuredInput?.hardVetos || []),
        ...(input.globalVetos || []),
      ],
      sonicProfile: {
        energyRange: input.structuredInput?.sonicProfile?.energyRange || "medium-high",
        hookSpeed: input.structuredInput?.sonicProfile?.hookSpeed || "instant_5_10s",
        productionStyle: input.structuredInput?.sonicProfile?.productionStyle || [],
        vocalPreference: input.structuredInput?.sonicProfile?.vocalPreference || [],
        contexts: input.structuredInput?.sonicProfile?.contexts || [],
        extraNotes: input.userNotes?.trim() ? [input.userNotes.trim()] : [],
      },
    });
    return recalculateConfidence(profile, input.language);
  }

  async synthesizeSignalsPatch(
    input: SynthesizeSignalsPatchInput
  ): Promise<SynthesizeSignalsPatchResult> {
    const langText = input.language === "en" ? "English" : "Vietnamese";
    const lines = input.signals
      .slice(0, 8)
      .map((s) => `- [${s.kind}] ${s.title} | user=${s.userScore ?? "?"} | tags=${(s.tags || []).join(",")}`)
      .join("\n");
    const raw = await this.complete(
      `Refine structured Music Taste DNA from signals in ${langText}. Return JSON {"shouldUpdate": boolean, "summary": string, "patch": {}}.\nArtists: ${input.profile.seedEntities.artists.join(", ")}\nSignals:\n${lines}`,
      true,
      input.signal
    );
    return JSON.parse(raw) as SynthesizeSignalsPatchResult;
  }

  async buildPlaylistDna(input: BuildPlaylistDnaInput): Promise<string> {
    if (input.referenceAudios.length > 0) {
      throw new Error(
        "Audio-based playlist DNA requires Gemini API. Remove audio links to generate from text description instead."
      );
    }
    const langText = input.language === "en" ? "English" : "Vietnamese";
    const trackLines = (input.existingTracks || [])
      .slice(0, 12)
      .map((t) => `- ${t.title} (${t.channel})`)
      .join("\n");
    return this.complete(
      `Create or refine a concise Markdown Playlist DNA (${langText}) for "${input.playlistName}".\nDescription: ${input.playlistDescription || ""}\nInstruction: ${input.userPrompt || ""}\nExisting DNA:\n${clipText(input.existingProfile || "", 2000)}\nTracks:\n${trackLines}`,
      false,
      input.signal
    );
  }

  async syncPlaylistToCoreDna(input: SyncPlaylistToCoreInput): Promise<SyncPlaylistToCoreResult> {
    const langText = input.language === "en" ? "English" : "Vietnamese";
    const raw = await this.complete(
      `Merge sub-taste from playlist "${input.playlistName}" into Core DNA concisely. Reply JSON {"updatedCoreDna": string, "summary": string} in ${langText}.\nPlaylist DNA:\n${clipText(input.playlistDna, 1800)}\nCore DNA:\n${clipText(input.coreDna, 3500)}`,
      true,
      input.signal
    );
    return JSON.parse(raw) as SyncPlaylistToCoreResult;
  }

  async generateSearchQueries(input: SearchQueriesInput): Promise<string[]> {
    const raw = await this.complete(
      `Generate 5 YouTube search queries matching this DNA and Vibe. Return JSON {"queries":[...]}.\nDNA:\n${clipText(input.coreDna, 3500)}\nVibe:\n${clipText(input.vibeContent, 1500)}\nExtra:${input.userPrompt || ""}`,
      true,
      input.signal
    );
    const parsed = JSON.parse(raw) as { queries?: string[] };
    return Array.isArray(parsed.queries) ? parsed.queries.slice(0, 5) : [];
  }

  async evolveDnaFromRating(input: EvolveDnaInput): Promise<EvolveDnaResult> {
    const raw = await this.complete(
      `Update core-dna.md if needed based on user rating ${input.userScore}/10 (note: ${input.userNote || ""}) for "${input.track.title}". Return JSON {"shouldUpdate": boolean, "learnedInsight": string, "updatedCoreDna": string}.\nCurrent:\n${clipText(input.coreDna, 3500)}`,
      true,
      input.signal
    );
    return JSON.parse(raw) as EvolveDnaResult;
  }

  async chat(input: ChatInput): Promise<ChatResult> {
    const msgs = input.messages
      .slice(-8)
      .map((m) => `${m.role}: ${m.content}`)
      .join("\n");
    const raw = await this.complete(
      `You are a music taste coach. Reply in ${input.language === "en" ? "English" : "Vietnamese"}. Return JSON {"reply": string, "suggestedDnaUpdate": string}.\nDNA:\n${clipText(input.coreDna, 3500)}\nChat:\n${msgs}`,
      true,
      input.signal
    );
    return JSON.parse(raw) as ChatResult;
  }
}
