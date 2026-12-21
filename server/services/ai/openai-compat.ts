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
import type { TrackEvaluation } from "../../types.js";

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

  private async complete(prompt: string, jsonMode = false): Promise<string> {
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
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
    };
    return data.choices?.[0]?.message?.content?.trim() || "";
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

  async generateSearchQueries(input: SearchQueriesInput): Promise<string[]> {
    const raw = await this.complete(
      `Generate 5 YouTube search queries matching this DNA and Vibe. Return JSON {"queries":[...]}.\nDNA:\n${input.coreDna}\nVibe:\n${input.vibeContent}\nExtra:${input.userPrompt || ""}`,
      true
    );
    const parsed = JSON.parse(raw) as { queries?: string[] };
    return Array.isArray(parsed.queries) ? parsed.queries.slice(0, 5) : [];
  }

  async evolveDnaFromRating(input: EvolveDnaInput): Promise<EvolveDnaResult> {
    const raw = await this.complete(
      `Update core-dna.md if needed based on user rating ${input.userScore}/10 (note: ${input.userNote || ""}) for "${input.track.title}". Return JSON {"shouldUpdate": boolean, "learnedInsight": string, "updatedCoreDna": string}.\nCurrent:\n${input.coreDna}`,
      true
    );
    return JSON.parse(raw) as EvolveDnaResult;
  }

  async chat(input: ChatInput): Promise<ChatResult> {
    const msgs = input.messages
      .slice(-10)
      .map((m) => `${m.role}: ${m.content}`)
      .join("\n");
    const raw = await this.complete(
      `You are a music taste coach. Reply in ${input.language === "en" ? "English" : "Vietnamese"}. Return JSON {"reply": string, "suggestedDnaUpdate": string}.\nDNA:\n${input.coreDna}\nChat:\n${msgs}`,
      true
    );
    return JSON.parse(raw) as ChatResult;
  }
}
