import { Router, type Request, type Response } from "express";
import { AiServiceError, getGeminiCooldowns } from "../services/ai/gemini.js";
import { getProvider, isApiConfigured } from "../services/ai/index.js";
import {
  checkDependencies,
  clearAudioCache,
  downloadAudio,
  extractVideoId,
  fetchYouTubeMixCandidates,
  getActiveMediaOpCount,
  getCacheStats,
  isLikelyDuplicateTitle,
  prepareAudioForAi,
  searchYouTube,
  streamAudio,
} from "../services/media.js";
import { ensureManagedTools, getToolInstallState } from "../services/tools.js";
import {
  applyProbingAnswer,
  applyProfilePatch,
  dismissProbingQuestion,
  resolvePendingChangeLogEntry,
  revertChangeLogEntry,
} from "../services/profile-v2.js";
import {
  appendBehaviorSignal,
  clearHistory,
  clearPendingSignals,
  createPlaylist,
  deletePlaylist,
  formatPlaylistProfile,
  getChatHistory,
  getConfig,
  getCoreDna,
  getCoreProfile,
  getHistory,
  getPendingSignals,
  getPlaylist,
  listPlaylists,
  saveChatHistory,
  saveConfig,
  saveCoreDna,
  saveCoreProfile,
  savePlaylist,
  updatePlaylist,
  upsertHistoryTrack,
  USER_DATA_DIR,
} from "../services/storage.js";
import { getUsageSnapshot, resetUsageToday } from "../services/usage.js";
import type {
  BehaviorSignal,
  ChatMessage,
  CookiesBrowser,
  CoreTasteProfile,
  PlaylistColor,
  TrackRecord,
} from "../types.js";

export const apiRouter = Router();

type HeavyJobKind = "hunt" | "evaluate" | "onboarding" | "playlist_dna";

let activeHeavyJob: {
  id: string;
  kind: HeavyJobKind;
  controller: AbortController;
} | null = null;

let signalFlushInFlight: Promise<{
  synthesized: boolean;
  applied: boolean;
  summary?: string;
}> | null = null;

let rateAiQueueTail: Promise<void> = Promise.resolve();

function enqueueRateAiTask<T>(task: () => Promise<T>): Promise<T> {
  const next = rateAiQueueTail.then(task, task);
  rateAiQueueTail = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function passesSceneScriptGuard(
  cand: import("../services/media.js").MediaMeta,
  profile: CoreTasteProfile | null
): boolean {
  if (!profile || profile.languages.strictLanguageLock === false) return true;
  const preferred = profile.languages.preferred || [];
  if (preferred.length === 0) return true;

  const joined = preferred.join(" | ").toLowerCase();
  const allowKr = /k-pop|kpop|hàn|korean/.test(joined);
  const allowJp = /j-pop|jpop|nhật|japanese|anime|city pop/.test(joined);
  const allowZh = /c-pop|cpop|hoa|chinese|mandopop|cantopop/.test(joined);

  const text = `${cand.title || ""} ${cand.channel || ""}`;

  // Reject Indic (Hindi/Devanagari, Bengali, Punjabi, Gujarati, Tamil, Telugu, Kannada, Malayalam), Arabic, Cyrillic, Thai scripts
  if (/[\u0900-\u0D7F\u0600-\u06FF\u0400-\u04FF\u0E00-\u0E7F]/.test(text)) {
    return false;
  }
  // Reject Hangul if Korean music is not selected
  if (!allowKr && /[\uAC00-\uD7AF\u1100-\u11FF]/.test(text)) {
    return false;
  }
  // Reject Hiragana/Katakana if Japanese music is not selected
  if (!allowJp && /[\u3040-\u30FF]/.test(text)) {
    return false;
  }
  // Reject CJK ideographs if neither Chinese nor Japanese music is selected
  if (!allowZh && !allowJp && /[\u4E00-\u9FFF]/.test(text)) {
    return false;
  }
  // Reject explicit South Asian / Middle Eastern regional tags when not selected
  const lower = text.toLowerCase();
  if (
    /\b(bollywood|punjabi|bhojpuri|hindi\s+song|tamil\s+song|telugu\s+song|marathi|gujarati|urdu\s+song|arabic\s+song|t-series)\b/i.test(
      lower
    )
  ) {
    return false;
  }
  return true;
}

export function abortAllActiveJobs(): void {
  if (activeHeavyJob) {
    activeHeavyJob.controller.abort();
    activeHeavyJob = null;
  }
}

function rejectIfBusyForMaintenance(
  res: Response,
  lang: "vi" | "en",
  options?: { checkMediaOps?: boolean }
): boolean {
  if (activeHeavyJob) {
    const runningLabel = formatJobKindLabel(activeHeavyJob.kind, lang);
    res.status(409).json({
      ok: false,
      busy: true,
      error:
        lang === "en"
          ? `Cannot perform this action while "${runningLabel}" is running. Wait or click Stop first.`
          : `Không thể thực hiện khi "${runningLabel}" đang chạy. Vui lòng đợi xong hoặc bấm Dừng trước.`,
    });
    return true;
  }
  if (getToolInstallState().installing) {
    res.status(409).json({
      ok: false,
      busy: true,
      error:
        lang === "en"
          ? "Audio tools are currently updating. Please wait a moment and try again."
          : "Đang cập nhật công cụ âm thanh. Vui lòng đợi xong rồi thử lại.",
    });
    return true;
  }
  if (options?.checkMediaOps && getActiveMediaOpCount() > 0) {
    res.status(409).json({
      ok: false,
      busy: true,
      error:
        lang === "en"
          ? "Audio download/processing is currently in progress. Please wait a few seconds."
          : "Đang có tiến trình tải/xử lý âm thanh hoạt động. Vui lòng đợi vài giây rồi thử lại.",
    });
    return true;
  }
  return false;
}

function formatJobKindLabel(kind: HeavyJobKind, lang: "vi" | "en"): string {
  if (lang === "en") {
    if (kind === "onboarding") return "Taste DNA setup";
    if (kind === "evaluate") return "Track evaluation";
    if (kind === "playlist_dna") return "Playlist DNA builder";
    return "Music discovery";
  }
  if (kind === "onboarding") return "Tạo hồ sơ gu gốc";
  if (kind === "evaluate") return "Chấm điểm link";
  if (kind === "playlist_dna") return "Tạo ADN cho Playlist";
  return "Khám phá nhạc";
}

function tryStartHeavyJob(
  kind: HeavyJobKind,
  _req: Request,
  res: Response,
  lang: "vi" | "en"
): { id: string; controller: AbortController } | null {
  if (getToolInstallState().installing) {
    const msg =
      lang === "en"
        ? "Audio tools (yt-dlp/ffmpeg) are currently updating. Please wait until finished."
        : "Đang cập nhật công cụ âm thanh (yt-dlp/ffmpeg). Vui lòng đợi hoàn tất trước khi chạy.";
    sendSse(res, "error", { message: msg, busy: true });
    res.end();
    return null;
  }
  if (activeHeavyJob) {
    const runningLabel = formatJobKindLabel(activeHeavyJob.kind, lang);
    const msg =
      lang === "en"
        ? `${runningLabel} is currently running. Please wait for it to finish or click Stop first.`
        : `Đang chạy tác vụ "${runningLabel}". Vui lòng đợi xong hoặc bấm Dừng trước khi chạy việc khác.`;
    sendSse(res, "error", { message: msg, busy: true, runningKind: activeHeavyJob.kind });
    res.end();
    return null;
  }
  const id = `${kind}-${Date.now()}`;
  const controller = new AbortController();
  activeHeavyJob = { id, kind, controller };

  res.on("close", () => {
    if (!res.writableEnded) {
      controller.abort();
    }
    if (activeHeavyJob?.id === id) {
      activeHeavyJob = null;
    }
  });

  return { id, controller };
}

function finishHeavyJob(id: string) {
  if (activeHeavyJob?.id === id) {
    activeHeavyJob = null;
  }
}

function sleepWithSignal(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function isFatalHuntError(err: unknown): boolean {
  if (err instanceof AiServiceError) {
    return err.code === "auth" || err.code === "quota_rpd" || err.code === "quota_rpm" || err.code === "aborted";
  }
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes("429") || msg.includes("xác minh tài khoản");
}

function initSse(res: Response) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
  });
}

function sendSse(res: Response, event: string, data: unknown) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

apiRouter.get("/system/status", async (req, res) => {
  const forceRefresh = req.query.refresh === "1";
  const deps = await checkDependencies(forceRefresh);
  const config = getConfig();
  const dna = getCoreDna();
  const toolInstall = getToolInstallState();
  res.json({
    ytDlp: deps.ytDlp,
    ffmpeg: deps.ffmpeg,
    toolsInstalling: toolInstall.installing,
    toolsInstallError: toolInstall.lastError,
    apiConfigured: isApiConfigured(config),
    provider: config.provider,
    providerSupportsAudio: config.provider === "gemini",
    hasCoreDna: dna.content.trim().length > 0,
    cacheStats: getCacheStats(),
    userDataPath: USER_DATA_DIR,
    usage: getUsageSnapshot(getGeminiCooldowns()),
    activeJob: activeHeavyJob ? { kind: activeHeavyJob.kind } : null,
  });
});

apiRouter.post("/system/tools/install", async (req, res) => {
  const cfg = getConfig();
  if (rejectIfBusyForMaintenance(res, cfg.language, { checkMediaOps: true })) {
    return;
  }
  try {
    const body = (req.body || {}) as { forceUpdateYtDlp?: boolean; forceUpdateFfmpeg?: boolean };
    const before = await checkDependencies();
    const installYtDlp = Boolean(body.forceUpdateYtDlp) || !before.ytDlp.available;
    const installFfmpeg = Boolean(body.forceUpdateFfmpeg) || !before.ffmpeg.available;

    const result = await ensureManagedTools({ installYtDlp, installFfmpeg });
    const after = await checkDependencies(true);
    res.json({
      ok: result.errors.length === 0 && after.ytDlp.available && after.ffmpeg.available,
      installed: result.installed,
      errors: result.errors,
      ytDlp: after.ytDlp,
      ffmpeg: after.ffmpeg,
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      errors: [err instanceof Error ? err.message : String(err)],
    });
  }
});

apiRouter.post("/usage/reset", (_req, res) => {
  res.json(resetUsageToday());
});

apiRouter.post("/jobs/cancel", (_req, res) => {
  if (activeHeavyJob) {
    activeHeavyJob.controller.abort();
    activeHeavyJob = null;
    res.json({ cancelled: true });
    return;
  }
  res.json({ cancelled: false });
});

apiRouter.get("/config", (_req, res) => {
  const cfg = getConfig();
  res.json({
    provider: cfg.provider,
    geminiModel: cfg.geminiModel,
    hasGeminiKey: Boolean(cfg.geminiApiKey?.trim()),
    geminiKeyMasked: cfg.geminiApiKey
      ? `${cfg.geminiApiKey.slice(0, 6)}...${cfg.geminiApiKey.slice(-4)}`
      : "",
    openaiCompat: {
      baseUrl: cfg.openaiCompat.baseUrl,
      model: cfg.openaiCompat.model,
      hasApiKey: Boolean(cfg.openaiCompat.apiKey?.trim()),
    },
    language: cfg.language,
    theme: cfg.theme || "light",
    ytDlpCookiesBrowser: cfg.ytDlpCookiesBrowser || "",
  });
});

apiRouter.put("/config", (req, res) => {
  const body = req.body as Record<string, unknown>;
  const current = getConfig();
  const validBrowsers = new Set(["", "chrome", "safari", "arc", "brave", "edge", "firefox"]);
  const next = saveConfig({
    provider: body.provider === "openai_compat" ? "openai_compat" : body.provider === "gemini" ? "gemini" : current.provider,
    geminiApiKey:
      typeof body.geminiApiKey === "string" ? body.geminiApiKey.trim() : current.geminiApiKey,
    geminiModel:
      typeof body.geminiModel === "string" && body.geminiModel.trim()
        ? body.geminiModel.trim()
        : current.geminiModel,
    language: body.language === "en" ? "en" : body.language === "vi" ? "vi" : current.language,
    theme: body.theme === "dark" ? "dark" : body.theme === "light" ? "light" : current.theme || "light",
    ytDlpCookiesBrowser:
      typeof body.ytDlpCookiesBrowser === "string" && validBrowsers.has(body.ytDlpCookiesBrowser)
        ? (body.ytDlpCookiesBrowser as CookiesBrowser)
        : current.ytDlpCookiesBrowser || "",
    openaiCompat:
      body.openaiCompat && typeof body.openaiCompat === "object"
        ? {
            baseUrl: String((body.openaiCompat as Record<string, unknown>).baseUrl ?? current.openaiCompat.baseUrl),
            model: String((body.openaiCompat as Record<string, unknown>).model ?? current.openaiCompat.model),
            apiKey:
              typeof (body.openaiCompat as Record<string, unknown>).apiKey === "string" &&
              String((body.openaiCompat as Record<string, unknown>).apiKey).trim() !== ""
                ? String((body.openaiCompat as Record<string, unknown>).apiKey).trim()
                : current.openaiCompat.apiKey,
          }
        : current.openaiCompat,
  });
  res.json({ ok: true, language: next.language, theme: next.theme, provider: next.provider });
});

apiRouter.get("/profile", (_req, res) => {
  res.json({
    ...getCoreDna(),
    structured: getCoreProfile(),
    pendingSignalsCount: getPendingSignals().length,
  });
});

apiRouter.put("/profile/structured", (req, res) => {
  if (activeHeavyJob?.kind === "onboarding") {
    const lang = getConfig().language;
    res.status(409).json({
      error:
        lang === "en"
          ? "Taste DNA setup is currently running. Please wait or click Stop before saving manual edits."
          : "Đang tạo hồ sơ gu gốc, vui lòng đợi xong hoặc bấm Dừng trước khi lưu chỉnh sửa thủ công.",
    });
    return;
  }
  const { profile } = req.body as { profile?: CoreTasteProfile };
  if (!profile || profile.version !== 2) {
    res.status(400).json({ error: "Valid CoreTasteProfile v2 is required" });
    return;
  }
  const lang = getConfig().language;
  const saved = saveCoreProfile(profile, lang);
  res.json({ ...saved, pendingSignalsCount: getPendingSignals().length });
});

apiRouter.post("/profile/probe-answer", (req, res) => {
  const { questionId, selectedOptions } = req.body as {
    questionId?: string;
    selectedOptions?: string[];
  };
  const current = getCoreProfile();
  if (!current || !questionId || !Array.isArray(selectedOptions)) {
    res.status(400).json({ error: "Core profile, questionId, and selectedOptions are required" });
    return;
  }
  const lang = getConfig().language;
  const updated = applyProbingAnswer(current, questionId, selectedOptions, lang);
  const saved = saveCoreProfile(updated, lang);
  res.json({ ...saved, pendingSignalsCount: getPendingSignals().length });
});

apiRouter.post("/profile/probe-dismiss", (req, res) => {
  const { questionId } = req.body as { questionId?: string };
  const current = getCoreProfile();
  if (!current || !questionId) {
    res.status(400).json({ error: "Core profile and questionId are required" });
    return;
  }
  const lang = getConfig().language;
  const updated = dismissProbingQuestion(current, questionId);
  const saved = saveCoreProfile(updated, lang);
  res.json({ ...saved, pendingSignalsCount: getPendingSignals().length });
});

apiRouter.post("/profile/changelog/:id/revert", (req, res) => {
  const current = getCoreProfile();
  if (!current) {
    res.status(404).json({ error: "Structured profile not found" });
    return;
  }
  const lang = getConfig().language;
  const updated = revertChangeLogEntry(current, req.params.id, lang);
  const saved = saveCoreProfile(updated, lang);
  res.json({ ...saved, pendingSignalsCount: getPendingSignals().length });
});

apiRouter.post("/profile/changelog/:id/resolve", (req, res) => {
  const { action } = req.body as { action?: "approve" | "dismiss" };
  const current = getCoreProfile();
  if (!current || (action !== "approve" && action !== "dismiss")) {
    res.status(400).json({ error: "Valid profile and action (approve|dismiss) required" });
    return;
  }
  const lang = getConfig().language;
  const updated = resolvePendingChangeLogEntry(current, req.params.id, action, lang);
  const saved = saveCoreProfile(updated, lang);
  res.json({ ...saved, pendingSignalsCount: getPendingSignals().length });
});

apiRouter.get("/media/search", async (req, res) => {
  const q = String(req.query.q || "").trim();
  if (!q) {
    res.status(400).json({ error: "Query q is required" });
    return;
  }
  const ac = new AbortController();
  req.on("close", () => ac.abort());
  try {
    const results = await searchYouTube([q], 6, ac.signal);
    res.json({ results });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Search failed" });
  }
});

apiRouter.put("/profile", (req, res) => {
  if (activeHeavyJob?.kind === "onboarding") {
    const lang = getConfig().language;
    res.status(409).json({
      error:
        lang === "en"
          ? "Taste DNA setup is currently running. Please wait or click Stop before saving manual edits."
          : "Đang tạo hồ sơ gu gốc, vui lòng đợi xong hoặc bấm Dừng trước khi lưu chỉnh sửa thủ công.",
    });
    return;
  }
  const { content } = req.body as { content?: string };
  if (typeof content !== "string") {
    res.status(400).json({ error: "content must be a string" });
    return;
  }
  res.json(saveCoreDna(content));
});

apiRouter.get("/history", (_req, res) => {
  res.json(getHistory());
});

apiRouter.get("/playlists", (_req, res) => {
  res.json(listPlaylists());
});

apiRouter.post("/playlists", (req, res) => {
  const { name, description, color, isExplore, profileContent } = req.body as {
    name?: string;
    description?: string;
    color?: PlaylistColor;
    isExplore?: boolean;
    profileContent?: string;
  };
  res.json(
    createPlaylist({
      name: name || "Playlist mới",
      description: description || "",
      color,
      isExplore,
      profileContent,
    })
  );
});

apiRouter.put("/playlists/:id", (req, res) => {
  const updated = updatePlaylist(req.params.id, req.body as Record<string, unknown>);
  if (!updated) {
    res.status(404).json({ error: "Playlist not found" });
    return;
  }
  res.json(updated);
});

apiRouter.delete("/playlists/:id", (req, res) => {
  const cfg = getConfig();
  if (rejectIfBusyForMaintenance(res, cfg.language)) {
    return;
  }
  res.json({ deleted: deletePlaylist(req.params.id) });
});

apiRouter.post("/playlists/:id/build-dna", async (req, res) => {
  initSse(res);
  const config = getConfig();
  const job = tryStartHeavyJob("playlist_dna", req, res, config.language);
  if (!job) return;
  const { signal } = job.controller;

  try {
    const playlist = getPlaylist(req.params.id);
    if (!playlist) {
      sendSse(res, "error", {
        message: config.language === "en" ? "Playlist not found." : "Không tìm thấy Playlist.",
      });
      res.end();
      return;
    }

    const {
      referenceUrls = [],
      userPrompt = "",
      includeExistingTracks = true,
    } = req.body as {
      referenceUrls?: string[];
      userPrompt?: string;
      includeExistingTracks?: boolean;
    };

    const refIds = Array.from(
      new Set(referenceUrls.map(extractVideoId).filter((x): x is string => Boolean(x)))
    );
    if (refIds.length > 5) {
      sendSse(res, "error", {
        message:
          config.language === "en"
            ? "Please use at most 5 reference links per Playlist DNA run."
            : "Vui lòng dùng tối đa 5 link mẫu mỗi lần tạo ADN cho Playlist.",
      });
      res.end();
      return;
    }

    const hasTracks = includeExistingTracks && playlist.tracks.length > 0;
    if (refIds.length === 0 && !userPrompt.trim() && !hasTracks) {
      sendSse(res, "error", {
        message:
          config.language === "en"
            ? "Please paste 1–5 reference links, write a description, or add tracks to the playlist first."
            : "Vui lòng dán 1–5 link mẫu, nhập mô tả gu nhạc, hoặc thêm bài vào playlist trước.",
      });
      res.end();
      return;
    }

    const provider = getProvider(config);
    const referenceAudios = [];
    for (let i = 0; i < refIds.length; i++) {
      if (signal.aborted) break;
      sendSse(res, "status", {
        message:
          config.language === "en"
            ? `Downloading reference track ${i + 1}/${refIds.length}...`
            : `Đang tải bài mẫu ${i + 1}/${refIds.length}...`,
      });
      referenceAudios.push(await downloadAudio(refIds[i], undefined, signal));
      if (i + 1 < refIds.length) await sleepWithSignal(700, signal);
    }

    if (signal.aborted) {
      res.end();
      return;
    }

    sendSse(res, "status", {
      message:
        config.language === "en"
          ? "AI is crafting this playlist's Taste DNA..."
          : "AI đang phân tích và viết ADN riêng cho Playlist...",
    });

    const markdown = await provider.buildPlaylistDna({
      playlistName: playlist.name,
      playlistDescription: playlist.description,
      existingProfile: playlist.profileContent,
      coreDna: getCoreDna().content,
      referenceAudios,
      existingTracks: includeExistingTracks
        ? playlist.tracks.map((tr) => ({
            title: tr.title,
            channel: tr.channel,
            summary: tr.evaluation?.summary,
          }))
        : [],
      userPrompt,
      language: config.language,
      signal,
    });

    const updated = updatePlaylist(playlist.id, {
      profileContent: markdown,
      ...(refIds.length > 0 ? { seedVideoIds: refIds } : {}),
    });
    sendSse(res, "usage", getUsageSnapshot(getGeminiCooldowns()));
    sendSse(res, "done", { playlist: updated, profileContent: markdown });
    res.end();
  } catch (err) {
    if (!signal.aborted) {
      sendSse(res, "usage", getUsageSnapshot(getGeminiCooldowns()));
      sendSse(res, "error", {
        message: err instanceof Error ? err.message : "Failed to build playlist DNA",
      });
    }
    res.end();
  } finally {
    finishHeavyJob(job.id);
  }
});

apiRouter.post("/playlists/:id/sync-core-dna", async (req, res) => {
  const config = getConfig();
  if (activeHeavyJob?.kind === "onboarding") {
    res.status(409).json({
      error:
        config.language === "en"
          ? "Taste DNA setup is currently running. Please wait before syncing."
          : "Đang tạo hồ sơ gu gốc, vui lòng đợi xong trước khi đồng bộ.",
    });
    return;
  }

  const playlist = getPlaylist(req.params.id);
  if (!playlist || !playlist.profileContent.trim()) {
    res.status(400).json({
      error:
        config.language === "en"
          ? "Playlist DNA is empty."
          : "Hồ sơ ADN của Playlist đang trống.",
    });
    return;
  }

  try {
    const provider = getProvider(config);
    const result = await provider.syncPlaylistToCoreDna({
      coreDna: getCoreDna().content,
      playlistName: playlist.name,
      playlistDna: playlist.profileContent,
      language: config.language,
    });
    saveCoreDna(result.updatedCoreDna);
    res.json({
      updatedCoreDna: result.updatedCoreDna,
      summary: result.summary,
      usage: getUsageSnapshot(getGeminiCooldowns()),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Sync failed",
    });
  }
});

apiRouter.post("/playlists/:id/tracks", (req, res) => {
  const playlist = getPlaylist(req.params.id);
  if (!playlist) {
    res.status(404).json({ error: "Playlist not found" });
    return;
  }
  const track = req.body as TrackRecord;
  if (!track?.videoId) {
    res.status(400).json({ error: "Invalid track" });
    return;
  }
  if (!playlist.tracks.some((t) => t.videoId === track.videoId)) {
    playlist.tracks.unshift(track);
    savePlaylist(playlist);
  }
  res.json(playlist);
});

apiRouter.delete("/playlists/:id/tracks/:videoId", (req, res) => {
  const playlist = getPlaylist(req.params.id);
  if (!playlist) {
    res.status(404).json({ error: "Playlist not found" });
    return;
  }
  playlist.tracks = playlist.tracks.filter((t) => t.videoId !== req.params.videoId);
  savePlaylist(playlist);
  res.json(playlist);
});

apiRouter.get("/playlists/:id/export/m3u", (req, res) => {
  const playlist = getPlaylist(req.params.id);
  if (!playlist) {
    res.status(404).send("Playlist not found");
    return;
  }
  const lines = ["#EXTM3U", `#PLAYLIST:${playlist.name}`];
  for (const t of playlist.tracks) {
    lines.push(`#EXTINF:${Math.round(t.durationSec || 0)},${t.channel} - ${t.title}`);
    lines.push(t.url);
  }
  res.setHeader("Content-Type", "audio/x-mpegurl; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${playlist.id}.m3u"`);
  res.send(lines.join("\n"));
});

apiRouter.post("/cache/clear", (_req, res) => {
  const cfg = getConfig();
  if (rejectIfBusyForMaintenance(res, cfg.language, { checkMediaOps: true })) {
    return;
  }
  const deleted = clearAudioCache();
  res.json({ deleted, cacheStats: getCacheStats() });
});

apiRouter.post("/history/clear", (_req, res) => {
  const cfg = getConfig();
  if (rejectIfBusyForMaintenance(res, cfg.language)) {
    return;
  }
  const deleted = clearHistory();
  res.json({ deleted });
});

apiRouter.get("/audio/:videoId", async (req, res) => {
  const videoId = extractVideoId(req.params.videoId);
  if (!videoId) {
    res.status(400).json({ error: "Invalid videoId" });
    return;
  }
  try {
    await streamAudio(req, res, videoId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Audio stream failed";
    if (!res.headersSent) {
      res.status(500).json({ error: message });
    }
  }
});

apiRouter.post("/onboarding/import", (req, res) => {
  const cfg = getConfig();
  if (rejectIfBusyForMaintenance(res, cfg.language)) {
    return;
  }
  const { content } = req.body as { content?: string };
  if (!content?.trim()) {
    res.status(400).json({ error: "Profile content cannot be empty" });
    return;
  }
  const saved = saveCoreDna(content.trim());
  res.json(saved);
});

apiRouter.post("/onboarding/build", async (req, res) => {
  initSse(res);
  const config = getConfig();
  const job = tryStartHeavyJob("onboarding", req, res, config.language);
  if (!job) return;
  const { signal } = job.controller;
  try {
    const {
      likedUrls = [],
      dislikedUrls = [],
      likedItems = [],
      dislikedItems = [],
      globalVetos = [],
      notes = "",
      structuredInput,
    } = req.body as {
      likedUrls?: string[];
      dislikedUrls?: string[];
      likedItems?: Array<{ url: string; tags?: string[]; note?: string }>;
      dislikedItems?: Array<{ url: string; tags?: string[]; note?: string }>;
      globalVetos?: string[];
      notes?: string;
      structuredInput?: Partial<CoreTasteProfile>;
    };
    const provider = getProvider(config);

    const normalizeItems = (
      items: Array<{ url: string; tags?: string[]; note?: string }>,
      fallbackUrls: string[]
    ) => {
      const source =
        items.length > 0
          ? items
          : fallbackUrls.map((url) => ({ url, tags: [] as string[], note: "" }));
      const seen = new Set<string>();
      const out: Array<{ id: string; tags: string[]; note: string }> = [];
      for (const item of source) {
        const id = extractVideoId(item.url || "");
        if (!id || seen.has(id)) continue;
        seen.add(id);
        out.push({
          id,
          tags: Array.isArray(item.tags) ? item.tags.filter(Boolean).slice(0, 8) : [],
          note: typeof item.note === "string" ? item.note.trim().slice(0, 240) : "",
        });
      }
      return out;
    };

    const likedList = normalizeItems(likedItems, likedUrls);
    const dislikedList = normalizeItems(dislikedItems, dislikedUrls);

    if (likedList.length === 0 && !structuredInput) {
      sendSse(res, "error", {
        message:
          config.language === "en"
            ? "Please provide at least 1 valid liked YouTube URL."
            : "Vui lòng dán ít nhất 1 link YouTube hợp lệ ở mục bài thích.",
      });
      res.end();
      return;
    }
    if (likedList.length > 5 || dislikedList.length > 3) {
      sendSse(res, "error", {
        message:
          config.language === "en"
            ? "Please keep onboarding to at most 5 liked tracks and 3 disliked tracks to avoid quota overload."
            : "Vui lòng chỉ nhập tối đa 5 bài thích và 3 bài ghét mỗi lần để AI nghe kỹ và tránh quá tải quota.",
      });
      res.end();
      return;
    }

    const likedAudios = [];
    for (let i = 0; i < likedList.length; i++) {
      if (signal.aborted) break;
      sendSse(res, "status", {
        step: "downloading",
        message:
          config.language === "en"
            ? `Downloading liked track ${i + 1}/${likedList.length}...`
            : `Đang tải bài thích ${i + 1}/${likedList.length}...`,
      });
      const dl = await downloadAudio(likedList[i].id, undefined, signal);
      likedAudios.push({ ...dl, tags: likedList[i].tags, note: likedList[i].note });
      if (i + 1 < likedList.length) await sleepWithSignal(800, signal);
    }

    const dislikedAudios = [];
    for (let i = 0; i < dislikedList.length; i++) {
      if (signal.aborted) break;
      sendSse(res, "status", {
        step: "downloading",
        message:
          config.language === "en"
            ? `Downloading disliked track ${i + 1}/${dislikedList.length}...`
            : `Đang tải bài ghét ${i + 1}/${dislikedList.length}...`,
      });
      const dl = await downloadAudio(dislikedList[i].id, undefined, signal);
      dislikedAudios.push({ ...dl, tags: dislikedList[i].tags, note: dislikedList[i].note });
      if (i + 1 < dislikedList.length) await sleepWithSignal(800, signal);
    }

    if (signal.aborted) {
      res.end();
      return;
    }

    sendSse(res, "status", {
      step: "synthesizing",
      message:
        config.language === "en"
          ? "AI is listening to your reference tracks and building Core Taste DNA..."
          : "AI đang nghe các bài mẫu kèm cảm nhận của bạn để tổng hợp Hồ sơ gu gốc...",
    });

    const structuredProfile = await provider.synthesizeStructuredOnboarding({
      likedAudios,
      dislikedAudios,
      globalVetos: Array.isArray(globalVetos) ? globalVetos.filter(Boolean).slice(0, 10) : [],
      userNotes: notes,
      structuredInput,
      language: config.language,
      signal,
    });

    const saved = saveCoreProfile(structuredProfile, config.language);
    if (likedList.length > 0) {
      saveConfig({ seedVideoIds: likedList.map((item) => item.id) });
    }
    sendSse(res, "usage", getUsageSnapshot(getGeminiCooldowns()));
    sendSse(res, "done", saved);
    res.end();
  } catch (err) {
    if (!signal.aborted) {
      sendSse(res, "error", { message: err instanceof Error ? err.message : "Onboarding failed" });
    }
    res.end();
  } finally {
    finishHeavyJob(job.id);
  }
});

apiRouter.post("/evaluate", async (req, res) => {
  initSse(res);
  const config = getConfig();
  const job = tryStartHeavyJob("evaluate", req, res, config.language);
  if (!job) return;
  const { signal } = job.controller;
  try {
    const { urls = [], playlistId } = req.body as {
      urls?: string[];
      playlistId?: string;
    };
    const targetPlaylistId = playlistId;
    const provider = getProvider(config);
    const dna = getCoreDna().content;
    const playlist = targetPlaylistId ? getPlaylist(targetPlaylistId) : null;
    const playlistProfile = playlist ? formatPlaylistProfile(playlist) : undefined;

    const videoIds = Array.from(
      new Set(urls.map(extractVideoId).filter((x): x is string => Boolean(x)))
    );

    if (videoIds.length === 0) {
      sendSse(res, "error", {
        message:
          config.language === "en"
            ? "No valid YouTube URLs found."
            : "Không tìm thấy link YouTube hợp lệ nào.",
      });
      res.end();
      return;
    }
    if (videoIds.length > 10) {
      sendSse(res, "error", {
        message:
          config.language === "en"
            ? "Please evaluate at most 10 links per batch to avoid hitting API rate limits."
            : "Vui lòng chấm tối đa 10 link mỗi lần để tránh chạm giới hạn tốc độ API.",
      });
      res.end();
      return;
    }

    const prefetchEvaluateTrack = (id: string) =>
      downloadAudio(id, undefined, signal).then(async (dl) => {
        if (!signal.aborted) {
          await prepareAudioForAi(dl.audioPath, dl.meta.durationSec, "evaluate", signal).catch(
            () => {}
          );
        }
        return dl;
      });

    const results: TrackRecord[] = [];
    let nextPrefetch: Promise<{ audioPath: string; meta: import("../services/media.js").MediaMeta }> | null =
      null;

    for (let i = 0; i < videoIds.length; i++) {
      if (signal.aborted) break;
      const id = videoIds[i];
      sendSse(res, "status", {
        current: i + 1,
        total: videoIds.length,
        videoId: id,
        phase: "downloading",
      });
      const { audioPath, meta } = nextPrefetch
        ? await nextPrefetch
        : await prefetchEvaluateTrack(id);
      nextPrefetch = null;
      if (signal.aborted) break;

      // Pipeline prefetch for the next track while AI listens to the current track
      if (i + 1 < videoIds.length && !signal.aborted) {
        nextPrefetch = prefetchEvaluateTrack(videoIds[i + 1]);
        nextPrefetch.catch(() => {});
      }

      sendSse(res, "status", {
        current: i + 1,
        total: videoIds.length,
        videoId: id,
        title: meta.title,
        phase: "listening",
      });
      const evaluation = await provider.evaluateAudio({
        audioPath,
        meta,
        coreDna: dna,
        structuredCore: getCoreProfile(),
        vibeContent: playlistProfile,
        language: config.language,
        signal,
      });

      const record: TrackRecord = {
        ...meta,
        playlistId: playlist?.id,
        evaluation,
        evaluatedAt: new Date().toISOString(),
      };
      upsertHistoryTrack(record);
      results.push(record);
      sendSse(res, "track", record);
      sendSse(res, "usage", getUsageSnapshot(getGeminiCooldowns()));

      if (i + 1 < videoIds.length && !signal.aborted) {
        await sleepWithSignal(800, signal);
      }
    }

    if (!signal.aborted) {
      sendSse(res, "done", { tracks: results });
    }
    res.end();
  } catch (err) {
    if (!signal.aborted) {
      sendSse(res, "usage", getUsageSnapshot(getGeminiCooldowns()));
      sendSse(res, "error", { message: err instanceof Error ? err.message : "Evaluation failed" });
    }
    res.end();
  } finally {
    finishHeavyJob(job.id);
  }
});

apiRouter.post("/hunt", async (req, res) => {
  initSse(res);
  const config = getConfig();
  const job = tryStartHeavyJob("hunt", req, res, config.language);
  if (!job) return;
  const { signal } = job.controller;
  try {
    const { playlistId, prompt = "", targetCount = 5 } = req.body as {
      playlistId?: string;
      prompt?: string;
      targetCount?: number;
    };
    const targetPlaylistId = playlistId;

    const provider = getProvider(config);
    const dna = getCoreDna().content;
    if (!dna.trim()) {
      sendSse(res, "error", {
        message:
          config.language === "en"
            ? "Please create your Core Taste DNA first before discovering tracks."
            : "Bạn cần tạo xong Hồ sơ gu gốc trước khi dùng chức năng Tìm nhạc.",
      });
      res.end();
      return;
    }
    const playlist = targetPlaylistId ? getPlaylist(targetPlaylistId) : null;
    const playlistProfile = formatPlaylistProfile(playlist);
    const history = getHistory();
    // Smart scoping: only block tracks already inside THIS playlist + tracks recently vetoed/low-scored (< 6.5)
    // so creating a new playlist or re-testing doesn't permanently starve top YouTube matches.
    const blockedIds = new Set<string>();
    const blockedTitles: string[] = [];

    if (playlist) {
      for (const tr of playlist.tracks) {
        blockedIds.add(tr.videoId);
        blockedTitles.push(tr.title);
      }
    }
    for (const h of history) {
      const lowScore =
        h.evaluation.vetoTriggered ||
        h.evaluation.predictedScore < 6.5 ||
        (typeof h.userScore === "number" && h.userScore < 6.5);
      if (lowScore) {
        blockedIds.add(h.videoId);
      }
    }

    // Build positive anchors & YouTube Radio Mix seed IDs (playlist-first, fallback to top-rated / onboarding seeds)
    const positiveAnchors: string[] = [];
    const mixSeedIds: string[] = [];

    if (playlist) {
      for (const id of playlist.seedVideoIds || []) mixSeedIds.push(id);
      for (const tr of playlist.tracks.slice(0, 4)) {
        mixSeedIds.push(tr.videoId);
        positiveAnchors.push(`${tr.title} — ${tr.channel}`);
      }
    }
    const topRated = history
      .filter(
        (h) =>
          (!playlist || h.playlistId === playlist.id || positiveAnchors.length < 3) &&
          ((typeof h.userScore === "number" && h.userScore >= 8) ||
            (!h.evaluation.vetoTriggered && h.evaluation.predictedScore >= 8))
      )
      .slice(0, 4);
    for (const tr of topRated) {
      mixSeedIds.push(tr.videoId);
      if (positiveAnchors.length < 6) {
        positiveAnchors.push(`${tr.title} — ${tr.channel}`);
      }
    }
    for (const id of config.seedVideoIds || []) {
      mixSeedIds.push(id);
    }

    const filterFreshUniqueCandidates = (
      raw: import("../services/media.js").MediaMeta[],
      alreadyQueuedIds: Set<string>,
      alreadyQueuedTitles: string[]
    ) => {
      const channelCounts = new Map<string, number>();
      const out: import("../services/media.js").MediaMeta[] = [];
      for (const c of raw) {
        if (blockedIds.has(c.videoId) || alreadyQueuedIds.has(c.videoId)) continue;
        // Skip duplicate remixes / re-uploads of the exact same song across channels
        if (alreadyQueuedTitles.some((t) => isLikelyDuplicateTitle(c.title, t))) {
          continue;
        }
        const chKey = (c.channel || "").trim().toLowerCase();
        const chCount = channelCounts.get(chKey) || 0;
        if (chKey && chCount >= 2) continue;

        alreadyQueuedIds.add(c.videoId);
        alreadyQueuedTitles.push(c.title);
        if (chKey) channelCounts.set(chKey, chCount + 1);
        out.push(c);
      }
      return out;
    };

    const prefetchCandidate = (cand: import("../services/media.js").MediaMeta) =>
      downloadAudio(cand.videoId, cand, signal).then(async (dl) => {
        if (!signal.aborted) {
          await prepareAudioForAi(dl.audioPath, dl.meta.durationSec, "evaluate", signal).catch(
            () => {}
          );
        }
        return dl;
      });

    const accepted: TrackRecord[] = [];
    const dropped: Array<{ title: string; score: number; reason: string }> = [];
    const queuedIds = new Set<string>();
    const queuedTitles = [...blockedTitles];
    const MAX_AUDITIONS = Math.max(targetCount * 3, 16);
    let totalAuditioned = 0;
    let fatalStopped = false;

    for (let round = 1; round <= 2 && accepted.length < targetCount && totalAuditioned < MAX_AUDITIONS; round++) {
      if (signal.aborted || fatalStopped) break;

      sendSse(res, "status", {
        phase: "queries",
        message:
          round === 1
            ? config.language === "en"
              ? "Crafting targeted search queries & seed mixes from your DNA..."
              : "Đang tạo từ khóa chuẩn & quét nguồn liên quan từ bài mẫu của bạn..."
            : config.language === "en"
            ? `Finding replacement tracks (${accepted.length}/${targetCount} matched so far)...`
            : `Đang tìm thêm bài thay thế để đủ số lượng (${accepted.length}/${targetCount} bài khớp)...`,
      });

      const queries = await provider.generateSearchQueries({
        coreDna: dna,
        structuredCore: getCoreProfile(),
        vibeContent: playlistProfile,
        userPrompt:
          round === 1
            ? prompt
            : `${prompt ? `${prompt}. ` : ""}Need fresh different tracks in the exact same core style/artists to replace vetoed tracks.`,
        positiveAnchors,
        excludeTitles: queuedTitles.slice(-10),
        isExplore: Boolean(playlist?.isExplore),
        language: config.language,
        signal,
      });
      sendSse(res, "usage", getUsageSnapshot(getGeminiCooldowns()));

      if (signal.aborted) break;

      sendSse(res, "status", {
        phase: "searching",
        queries,
        message:
          config.language === "en"
            ? "Pulling YouTube seed mixes & searching candidates..."
            : "Đang kéo bài liên quan từ bài mẫu & lọc trùng trên YouTube...",
      });

      // Hybrid discovery on Round 1: blend YouTube Radio Mix of loved seeds FIRST + smart search results
      const [mixCandidates, searchCandidates] = await Promise.all([
        round === 1 && !playlist?.isExplore && mixSeedIds.length > 0
          ? fetchYouTubeMixCandidates(mixSeedIds, 7, signal)
          : Promise.resolve([]),
        searchYouTube(queries, 5, signal),
      ]);

      // Interleave mix candidates & search candidates so we get high-relevance related tracks + fresh query discoveries
      const blendedRaw: import("../services/media.js").MediaMeta[] = [];
      const maxLen = Math.max(mixCandidates.length, searchCandidates.length);
      for (let k = 0; k < maxLen; k++) {
        if (k < mixCandidates.length) blendedRaw.push(mixCandidates[k]);
        if (k < searchCandidates.length) blendedRaw.push(searchCandidates[k]);
      }

      // Soft re-rank ONLY (never hard-bans any track):
      // If user explicitly hard-vetoed a version tag (e.g. Vinahouse, Nightcore, Slowed, Remix, Karaoke, Cover, Live),
      // push tracks with an explicit bracketed/suffix version label to the back of the queue.
      const VERSION_TAG_PATTERNS: Array<{ vetoKeywords: string[]; labelRegex: RegExp }> = [
        { vetoKeywords: ["vinahouse", "house lak", "nonstop"], labelRegex: /\b(vinahouse|house\s*lak|nonstop|dj\s*mix)\b/i },
        { vetoKeywords: ["nightcore", "sped up", "speed up"], labelRegex: /[\(\[【\-|\/]\s*[^)\]\】]*\b(nightcore|sped\s*up|speed\s*up)\b/i },
        { vetoKeywords: ["slowed", "reverb"], labelRegex: /[\(\[【\-|\/]\s*[^)\]\】]*\b(slowed(\s*\+\s*reverb)?|reverb)\b/i },
        { vetoKeywords: ["remix"], labelRegex: /[\(\[【\-|\/]\s*[^)\]\】]*\b(remix|dj\s+remix)\b/i },
        { vetoKeywords: ["karaoke", "beat only", "instrumental"], labelRegex: /[\(\[【\-|\/]\s*[^)\]\】]*\b(karaoke|beat\s*only)\b/i },
        { vetoKeywords: ["8d", "bass boosted"], labelRegex: /[\(\[【\-|\/]\s*[^)\]\】]*\b(8d\s*audio|bass\s*boosted)\b/i },
        { vetoKeywords: ["cover"], labelRegex: /[\(\[【\-|\/]\s*[^)\]\】]*\b(cover)\b/i },
        { vetoKeywords: ["live"], labelRegex: /[\(\[【\-|\/]\s*[^)\]\】]*\b(live(\s+(at|in|session|performance|version))?)\b/i },
      ];
      const coreProfile = getCoreProfile();
      const vetoCorpus = (coreProfile?.hardVetos || []).join(" | ").toLowerCase();
      const activeDemoteRegexes = VERSION_TAG_PATTERNS.filter((p) =>
        p.vetoKeywords.some((kw) => vetoCorpus.includes(kw))
      ).map((p) => p.labelRegex);

      const remainingBudget = MAX_AUDITIONS - totalAuditioned;
      const freshCandidates = filterFreshUniqueCandidates(
        blendedRaw,
        queuedIds,
        queuedTitles
      ).filter((item) => passesSceneScriptGuard(item, coreProfile));

      // Layer 3: Single lightweight flash-lite metadata prioritization (NEVER deletes tracks; puts best scene/genre/artist matches first)
      let rankedCandidates = freshCandidates;
      if (freshCandidates.length > 2 && provider.rankCandidatesByMetadata && !signal.aborted) {
        try {
          const order = await provider.rankCandidatesByMetadata({
            candidates: freshCandidates.map((item, idx) => ({
              index: idx,
              title: item.title,
              channel: item.channel,
              durationText: item.durationText,
            })),
            structuredCore: coreProfile,
            vibeContent: playlistProfile || undefined,
            userPrompt: prompt,
            language: config.language,
            signal,
          });
          rankedCandidates = order
            .map((idx) => freshCandidates[idx])
            .filter((x): x is import("../services/media.js").MediaMeta => Boolean(x));
          sendSse(res, "usage", getUsageSnapshot(getGeminiCooldowns()));
        } catch {
          rankedCandidates = freshCandidates;
        }
      }

      const priorityQueue: import("../services/media.js").MediaMeta[] = [];
      const demotedQueue: import("../services/media.js").MediaMeta[] = [];
      for (const item of rankedCandidates) {
        if (activeDemoteRegexes.some((rx) => rx.test(item.title))) {
          demotedQueue.push(item);
        } else {
          priorityQueue.push(item);
        }
      }
      const candidates = [...priorityQueue, ...demotedQueue].slice(0, remainingBudget);

      if (signal.aborted) break;

      if (candidates.length === 0) {
        if (round === 1 && accepted.length === 0) {
          sendSse(res, "error", {
            message:
              config.language === "en"
                ? "No fresh YouTube candidates found. Try adjusting your prompt or playlist profile."
                : "Không tìm thấy bài mới nào (không trùng lặp). Hãy thử đổi mô tả tìm kiếm hoặc hồ sơ playlist.",
          });
          res.end();
          return;
        }
        break;
      }

      // Controlled 2-way parallel prefetch + evaluation (drops to 1-way automatically if Gemini reports cooldown)
      const prefetchMap = new Map<
        number,
        Promise<{ audioPath: string; meta: import("../services/media.js").MediaMeta }>
      >();
      const ensurePrefetched = (idx: number) => {
        if (idx >= candidates.length || prefetchMap.has(idx) || signal.aborted) return;
        const p = prefetchCandidate(candidates[idx]);
        p.catch(() => {});
        prefetchMap.set(idx, p);
      };

      // Warm up the first 2 candidates immediately
      ensurePrefetched(0);
      ensurePrefetched(1);

      let cursor = 0;
      const runWorker = async () => {
        while (!signal.aborted && !fatalStopped && accepted.length < targetCount) {
          // If Gemini is actively cooling down on any model, keep only 1 worker running to avoid 429 spikes
          const idx = cursor;
          if (idx >= candidates.length) break;
          cursor += 1;

          // Keep 2 upcoming tracks prefetched ahead of workers
          ensurePrefetched(idx + 1);
          ensurePrefetched(idx + 2);

          const c = candidates[idx];
          totalAuditioned += 1;
          const auditionIndex = totalAuditioned;

          try {
            sendSse(res, "status", {
              phase: "auditioning",
              index: auditionIndex,
              poolSize: Math.max(auditionIndex, candidates.length),
              acceptedCount: accepted.length,
              targetCount,
              title: c.title,
            });

            const prefetched = prefetchMap.get(idx);
            prefetchMap.delete(idx);
            const { audioPath, meta } = prefetched
              ? await prefetched
              : await prefetchCandidate(c);

            if (signal.aborted || fatalStopped || accepted.length >= targetCount) break;

            const evaluation = await provider.evaluateAudio({
              audioPath,
              meta,
              coreDna: dna,
              structuredCore: coreProfile,
              vibeContent: playlistProfile || undefined,
              language: config.language,
              signal,
            });

            if (signal.aborted || fatalStopped) break;

            const record: TrackRecord = {
              ...meta,
              playlistId: playlist?.id,
              evaluation,
              evaluatedAt: new Date().toISOString(),
            };
            upsertHistoryTrack(record);
            blockedIds.add(record.videoId);

            if (evaluation.vetoTriggered || evaluation.predictedScore < 6.5) {
              dropped.push({
                title: meta.title,
                score: evaluation.predictedScore,
                reason: evaluation.vetoReason || evaluation.summary,
              });
              sendSse(res, "dropped", {
                title: meta.title,
                score: evaluation.predictedScore,
                reason: evaluation.vetoReason || evaluation.summary,
              });
            } else if (accepted.length < targetCount) {
              accepted.push(record);
              sendSse(res, "track", record);
            }
            sendSse(res, "usage", getUsageSnapshot(getGeminiCooldowns()));

            if (getGeminiCooldowns().size > 0 && accepted.length < targetCount && !signal.aborted) {
              await sleepWithSignal(600, signal);
            }
          } catch (err) {
            if (signal.aborted) break;
            if (isFatalHuntError(err)) {
              fatalStopped = true;
              sendSse(res, "usage", getUsageSnapshot(getGeminiCooldowns()));
              sendSse(res, "error", {
                message:
                  err instanceof Error
                    ? err.message
                    : "Hunt stopped due to rate limit or auth error",
              });
              break;
            }
            // skip single broken candidate
          }
        }
      };

      const workerCount = Math.min(2, Math.max(1, targetCount - accepted.length), candidates.length);
      await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
    }

    if (!signal.aborted) {
      sendSse(res, "usage", getUsageSnapshot(getGeminiCooldowns()));
      sendSse(res, "done", { tracks: accepted, dropped });
    }
    res.end();
  } catch (err) {
    if (!signal.aborted) {
      sendSse(res, "usage", getUsageSnapshot(getGeminiCooldowns()));
      sendSse(res, "error", { message: err instanceof Error ? err.message : "Hunt failed" });
    }
    res.end();
  } finally {
    finishHeavyJob(job.id);
  }
});

async function flushSignalsWithAi(): Promise<{
  synthesized: boolean;
  applied: boolean;
  summary?: string;
}> {
  if (signalFlushInFlight) {
    return signalFlushInFlight;
  }
  const core = getCoreProfile();
  const signals = getPendingSignals();
  const config = getConfig();
  if (!core || signals.length === 0 || !isApiConfigured(config) || activeHeavyJob) {
    return { synthesized: false, applied: false };
  }
  const run = async () => {
    const provider = getProvider(config);
    const result = await provider.synthesizeSignalsPatch({
      profile: core,
      signals,
      language: config.language,
    });
    clearPendingSignals();
    if (!result.shouldUpdate) {
      return { synthesized: true, applied: false, summary: result.summary };
    }
    const patched = applyProfilePatch(core, result.patch, {
      source: "batch_signals",
      summary: result.summary || "Refined from recent listening signals",
      language: config.language,
      newOpenQuestions: result.newOpenQuestions,
    });
    saveCoreProfile(patched.profile, config.language);
    return { synthesized: true, applied: patched.applied, summary: result.summary };
  };
  signalFlushInFlight = run().finally(() => {
    signalFlushInFlight = null;
  });
  return signalFlushInFlight;
}

apiRouter.post("/signals", async (req, res) => {
  const body = req.body as Partial<BehaviorSignal> & { flush?: boolean };
  if (!body.kind || !body.videoId || !body.title) {
    res.status(400).json({ error: "kind, videoId, and title are required" });
    return;
  }
  const signalItem: BehaviorSignal = {
    id: `sig_${Date.now()}`,
    at: new Date().toISOString(),
    kind: body.kind,
    videoId: body.videoId,
    title: body.title,
    channel: body.channel || "YouTube",
    predictedScore: body.predictedScore,
    userScore: body.userScore,
    tags: Array.isArray(body.tags) ? body.tags.slice(0, 8) : undefined,
    note: typeof body.note === "string" ? body.note.slice(0, 200) : undefined,
    listenRatio: typeof body.listenRatio === "number" ? body.listenRatio : undefined,
    listenedSec: typeof body.listenedSec === "number" ? body.listenedSec : undefined,
  };
  const queue = appendBehaviorSignal(signalItem);
  if ((body.flush || queue.length >= 4) && !activeHeavyJob) {
    try {
      const outcome = await flushSignalsWithAi();
      res.json({ pendingCount: getPendingSignals().length, ...outcome });
      return;
    } catch {
      // keep queued signals if AI fails
    }
  }
  res.json({ pendingCount: queue.length, synthesized: false, applied: false });
});

apiRouter.post("/signals/flush", async (_req, res) => {
  try {
    const outcome = await flushSignalsWithAi();
    res.json({ pendingCount: getPendingSignals().length, ...outcome });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to synthesize signals" });
  }
});

apiRouter.post("/rate", async (req, res) => {
  const { videoId, userScore, userNote = "", tags = [] } = req.body as {
    videoId?: string;
    userScore?: number;
    userNote?: string;
    tags?: string[];
  };
  if (!videoId || typeof userScore !== "number") {
    res.status(400).json({ error: "videoId and numeric userScore required" });
    return;
  }

  const history = getHistory();
  const existing = history.find((t) => t.videoId === videoId);
  if (!existing) {
    res.status(404).json({ error: "Track not found in history" });
    return;
  }

  const updated: TrackRecord = {
    ...existing,
    userScore,
    userNote,
    ratedAt: new Date().toISOString(),
  };
  upsertHistoryTrack(updated);

  const config = getConfig();
  let learnedInsight = "";
  let dnaUpdated = false;

  const cleanTags = Array.isArray(tags) ? tags.filter(Boolean).slice(0, 8) : [];
  const isolatedSignal: BehaviorSignal = {
    id: `sig_rate_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(),
    kind: cleanTags.length > 0 ? "quick_feedback" : "rate",
    videoId: existing.videoId,
    title: existing.title,
    channel: existing.channel,
    predictedScore: existing.evaluation?.predictedScore,
    userScore,
    tags: cleanTags,
    note: userNote,
  };

  const scoreDelta = Math.abs(userScore - (existing.evaluation?.predictedScore ?? userScore));
  const shouldCallAi = scoreDelta >= 1.5 || userNote.trim().length > 0 || cleanTags.length > 0;

  if (shouldCallAi && isApiConfigured(config)) {
    try {
      // Strictly serialize per-track rating analysis in FIFO order using ONLY this single track's signal
      // so rapid saves on 2 different tracks NEVER merge notes or cross-contaminate returned insights.
      const aiOutcome = await enqueueRateAiTask(async () => {
        const latestConfig = getConfig();
        const provider = getProvider(latestConfig);
        const structured = getCoreProfile();
        if (structured) {
          const result = await provider.synthesizeSignalsPatch({
            profile: structured,
            signals: [isolatedSignal],
            language: latestConfig.language,
          });
          if (!result.shouldUpdate) {
            return { summary: result.summary || "", applied: false };
          }
          const patched = applyProfilePatch(structured, result.patch, {
            source: "batch_signals",
            summary: result.summary || `Refined from rating "${existing.title}"`,
            language: latestConfig.language,
            newOpenQuestions: result.newOpenQuestions,
          });
          saveCoreProfile(patched.profile, latestConfig.language);
          return { summary: result.summary || "", applied: patched.applied };
        }
        const dna = getCoreDna().content;
        const evolved = await provider.evolveDnaFromRating({
          coreDna: dna,
          track: existing,
          userScore,
          userNote,
          language: latestConfig.language,
        });
        if (evolved.shouldUpdate && evolved.updatedCoreDna.trim()) {
          saveCoreDna(evolved.updatedCoreDna);
          return { summary: evolved.learnedInsight, applied: true };
        }
        return { summary: evolved.learnedInsight, applied: false };
      });
      learnedInsight = aiOutcome.summary;
      dnaUpdated = aiOutcome.applied;
    } catch {
      // non-fatal if AI evolution fails
    }
  }

  res.json({ track: updated, learnedInsight, dnaUpdated });
});

apiRouter.get("/chat", (_req, res) => {
  res.json(getChatHistory());
});

apiRouter.delete("/chat", (_req, res) => {
  saveChatHistory([]);
  res.json({ cleared: true });
});

apiRouter.post("/chat", async (req, res) => {
  const { message, playlistId } = req.body as {
    message?: string;
    playlistId?: string;
  };
  if (!message?.trim()) {
    res.status(400).json({ error: "Message is empty" });
    return;
  }

  const config = getConfig();
  const history = getChatHistory();
  const userMsg: ChatMessage = {
    id: `u-${Date.now()}`,
    role: "user",
    content: message.trim(),
    timestamp: new Date().toISOString(),
  };
  const nextMessages = [...history, userMsg];

  try {
    const provider = getProvider(config);
    const dna = getCoreDna().content;
    const targetId = playlistId;
    const playlist = targetId ? getPlaylist(targetId) : null;
    const playlistProfile = playlist ? formatPlaylistProfile(playlist) : undefined;
    const result = await provider.chat({
      messages: nextMessages,
      coreDna: dna,
      structuredCore: getCoreProfile(),
      vibeContent: playlistProfile,
      recentHistory: getHistory(),
      language: config.language,
    });

    const assistantMsg: ChatMessage = {
      id: `a-${Date.now()}`,
      role: "assistant",
      content: result.reply,
      timestamp: new Date().toISOString(),
      suggestedDnaUpdate: result.suggestedDnaUpdate,
      appliedUpdate: false,
    };

    const saved = saveChatHistory([...nextMessages, assistantMsg]);
    res.json({ messages: saved, assistantMsg });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Chat failed" });
  }
});

apiRouter.post("/chat/:messageId/apply-dna", (req, res) => {
  const messages = getChatHistory();
  const target = messages.find((m) => m.id === req.params.messageId);
  if (!target?.suggestedDnaUpdate) {
    res.status(404).json({ error: "Suggested DNA update not found" });
    return;
  }
  saveCoreDna(target.suggestedDnaUpdate);
  target.appliedUpdate = true;
  saveChatHistory(messages);
  res.json({ ok: true, messages });
});
