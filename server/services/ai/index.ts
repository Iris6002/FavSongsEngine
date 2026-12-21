import type { AppConfig } from "../../types.js";
import { GeminiProvider } from "./gemini.js";
import { OpenAICompatProvider } from "./openai-compat.js";
import type { AIProvider } from "./types.js";

export function isApiConfigured(config: AppConfig): boolean {
  if (config.provider === "gemini") {
    return Boolean(config.geminiApiKey?.trim());
  }
  return Boolean(
    config.openaiCompat?.baseUrl?.trim() &&
      config.openaiCompat?.apiKey?.trim() &&
      config.openaiCompat?.model?.trim()
  );
}

export function getProvider(config: AppConfig): AIProvider {
  if (config.provider === "gemini") {
    if (!config.geminiApiKey?.trim()) {
      throw new Error("Gemini API Key is not configured. Please add your key in Settings.");
    }
    return new GeminiProvider(config.geminiApiKey.trim(), config.geminiModel || "gemini-2.5-flash");
  }

  const { baseUrl, apiKey, model } = config.openaiCompat;
  if (!baseUrl?.trim() || !apiKey?.trim() || !model?.trim()) {
    throw new Error("OpenAI-compatible provider settings are incomplete.");
  }
  return new OpenAICompatProvider(baseUrl.trim(), apiKey.trim(), model.trim());
}
