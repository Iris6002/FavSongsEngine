import fs from "node:fs";
import path from "node:path";
import type { AiErrorKind, ModelUsageEntry, UsageSnapshot } from "../types.js";
import { USER_DATA_DIR } from "./storage.js";

const USAGE_PATH = path.join(USER_DATA_DIR, "usage.json");

interface StoredUsage {
  date: string;
  requestsToday: number;
  promptTokensToday: number;
  outputTokensToday: number;
  totalTokensToday: number;
  audioSecondsSavedToday: number;
  lastModel: string;
  lastUpdatedAt: string | null;
  byModel: Record<string, ModelUsageEntry>;
}

const recentRequestTimestamps: number[] = [];
let lastErrorKind: AiErrorKind | null = null;

function getLocalDateString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function emptyUsage(date = getLocalDateString()): StoredUsage {
  return {
    date,
    requestsToday: 0,
    promptTokensToday: 0,
    outputTokensToday: 0,
    totalTokensToday: 0,
    audioSecondsSavedToday: 0,
    lastModel: "",
    lastUpdatedAt: null,
    byModel: {},
  };
}

function loadStoredUsage(): StoredUsage {
  const today = getLocalDateString();
  try {
    if (!fs.existsSync(USAGE_PATH)) {
      return emptyUsage(today);
    }
    const raw = JSON.parse(fs.readFileSync(USAGE_PATH, "utf8")) as Partial<StoredUsage>;
    if (raw.date !== today) {
      const fresh = emptyUsage(today);
      saveStoredUsage(fresh);
      return fresh;
    }
    return {
      ...emptyUsage(today),
      ...raw,
      byModel: raw.byModel && typeof raw.byModel === "object" ? raw.byModel : {},
    };
  } catch {
    return emptyUsage(today);
  }
}

function saveStoredUsage(data: StoredUsage) {
  try {
    if (!fs.existsSync(USER_DATA_DIR)) {
      fs.mkdirSync(USER_DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(USAGE_PATH, JSON.stringify(data, null, 2), "utf8");
  } catch {
    // ignore disk errors for usage telemetry
  }
}

function pruneRecentTimestamps(now = Date.now()) {
  const cutoff = now - 60_000;
  while (recentRequestTimestamps.length > 0 && recentRequestTimestamps[0] < cutoff) {
    recentRequestTimestamps.shift();
  }
}

export function recordAiUsage(params: {
  model: string;
  promptTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  audioSecondsSaved?: number;
}) {
  const now = Date.now();
  recentRequestTimestamps.push(now);
  pruneRecentTimestamps(now);
  lastErrorKind = null;

  const usage = loadStoredUsage();
  const promptTokens = Math.max(0, Math.round(params.promptTokens || 0));
  const outputTokens = Math.max(0, Math.round(params.outputTokens || 0));
  const totalTokens = Math.max(
    promptTokens + outputTokens,
    Math.round(params.totalTokens || 0)
  );
  const audioSecondsSaved = Math.max(0, Math.round(params.audioSecondsSaved || 0));

  usage.requestsToday += 1;
  usage.promptTokensToday += promptTokens;
  usage.outputTokensToday += outputTokens;
  usage.totalTokensToday += totalTokens;
  usage.audioSecondsSavedToday += audioSecondsSaved;
  usage.lastModel = params.model;
  usage.lastUpdatedAt = new Date(now).toISOString();

  const existingModel = usage.byModel[params.model] || {
    requests: 0,
    promptTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
  };
  usage.byModel[params.model] = {
    requests: existingModel.requests + 1,
    promptTokens: existingModel.promptTokens + promptTokens,
    outputTokens: existingModel.outputTokens + outputTokens,
    totalTokens: existingModel.totalTokens + totalTokens,
  };

  saveStoredUsage(usage);
}

export function recordAiError(kind: AiErrorKind) {
  lastErrorKind = kind;
}

export function getUsageSnapshot(cooldownMap?: Map<string, number>): UsageSnapshot {
  const now = Date.now();
  pruneRecentTimestamps(now);
  const usage = loadStoredUsage();
  const cooldownModels: Array<{ model: string; retryAfterSec: number }> = [];

  if (cooldownMap) {
    for (const [model, until] of cooldownMap.entries()) {
      if (until > now) {
        cooldownModels.push({
          model,
          retryAfterSec: Math.ceil((until - now) / 1000),
        });
      }
    }
  }

  return {
    ...usage,
    requestsLastMinute: recentRequestTimestamps.length,
    cooldownModels,
    lastErrorKind,
  };
}

export function resetUsageToday(): UsageSnapshot {
  const fresh = emptyUsage(getLocalDateString());
  saveStoredUsage(fresh);
  recentRequestTimestamps.length = 0;
  lastErrorKind = null;
  return getUsageSnapshot();
}
