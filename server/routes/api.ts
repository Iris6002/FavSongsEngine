import { Router, type Response } from "express";
import { getProvider, isApiConfigured } from "../services/ai/index.js";
import {
  checkDependencies,
  clearAudioCache,
  downloadAudio,
  extractVideoId,
  getCacheStats,
  searchYouTube,
  streamAudio,
} from "../services/media.js";
import {
  createPlaylist,
  deletePlaylist,
  formatPlaylistProfile,
  getChatHistory,
  getConfig,
  getCoreDna,
  getHistory,
  getPlaylist,
  listPlaylists,
  saveChatHistory,
  saveConfig,
  saveCoreDna,
  savePlaylist,
  updatePlaylist,
  upsertHistoryTrack,
  USER_DATA_DIR,
} from "../services/storage.js";
import type { ChatMessage, CookiesBrowser, PlaylistColor, TrackRecord } from "../types.js";

export const apiRouter = Router();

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

apiRouter.get("/system/status", async (_req, res) => {
  const deps = await checkDependencies();
  const config = getConfig();
  const dna = getCoreDna();
  res.json({
    ytDlp: deps.ytDlp,
    ffmpeg: deps.ffmpeg,
    apiConfigured: isApiConfigured(config),
    provider: config.provider,
    providerSupportsAudio: config.provider === "gemini",
    hasCoreDna: dna.content.trim().length > 0,
    cacheStats: getCacheStats(),
    userDataPath: USER_DATA_DIR,
  });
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

apiRouter.get("/gemini/models", async (_req, res) => {
  const cfg = getConfig();
  const key = cfg.geminiApiKey?.trim();
  if (!key) {
    res.json({ models: [] });
    return;
  }
  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`
    );
    if (!resp.ok) {
      res.status(resp.status).json({ models: [], error: `HTTP ${resp.status}` });
      return;
    }
    const data = (await resp.json()) as {
      models?: Array<{
        name: string;
        displayName?: string;
        supportedGenerationMethods?: string[];
      }>;
    };
    // Strictly keep only core multimodal Gemini Flash/Pro models suitable for audio/music analysis
    const AUDIO_MODEL_ALLOWLIST =
      /^gemini-3(\.\d+)?-(flash-lite|flash|pro)(-(preview|latest))?$/;
    const FALLBACK_AUDIO_ALLOWLIST =
      /^gemini-2\.5-(flash-lite|flash|pro)(-(preview|latest))?$/;

    const allSupported = (data.models || [])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
      .map((m) => ({
        id: m.name.replace(/^models\//, ""),
        displayName: m.displayName || m.name.replace(/^models\//, ""),
      }));

    const primary = allSupported.filter((m) => AUDIO_MODEL_ALLOWLIST.test(m.id));
    const filtered =
      primary.length > 0
        ? primary
        : allSupported.filter((m) => FALLBACK_AUDIO_ALLOWLIST.test(m.id));

    const models = filtered.sort((a, b) => {
      const rank = (id: string) => {
        if (id === "gemini-3.5-flash-lite") return 0;
        if (id === "gemini-3.8-flash") return 1;
        if (id.startsWith("gemini-3") && id.includes("flash-lite")) return 2;
        if (id.startsWith("gemini-3") && id.includes("flash")) return 3;
        if (id.startsWith("gemini-3") && id.includes("pro")) return 4;
        return 10;
      };
      return rank(a.id) - rank(b.id) || a.id.localeCompare(b.id);
    });
    res.json({ models });
  } catch (err) {
    res.status(500).json({
      models: [],
      error: err instanceof Error ? err.message : "Failed to list models",
    });
  }
});

apiRouter.get("/profile", (_req, res) => {
  res.json(getCoreDna());
});

apiRouter.put("/profile", (req, res) => {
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
  res.json({ deleted: deletePlaylist(req.params.id) });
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
  const deleted = clearAudioCache();
  res.json({ deleted, cacheStats: getCacheStats() });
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
  try {
    const { likedUrls = [], dislikedUrls = [], notes = "" } = req.body as {
      likedUrls?: string[];
      dislikedUrls?: string[];
      notes?: string;
    };
    const config = getConfig();
    const provider = getProvider(config);

    const likedIds = likedUrls.map(extractVideoId).filter((x): x is string => Boolean(x));
    const dislikedIds = dislikedUrls.map(extractVideoId).filter((x): x is string => Boolean(x));

    if (likedIds.length === 0) {
      sendSse(res, "error", { message: "Please provide at least 1 valid liked YouTube URL." });
      res.end();
      return;
    }

    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const likedAudios = [];
    for (let i = 0; i < likedIds.length; i++) {
      sendSse(res, "status", {
        step: "downloading",
        message: `Downloading liked track ${i + 1}/${likedIds.length}...`,
      });
      likedAudios.push(await downloadAudio(likedIds[i]));
      if (i + 1 < likedIds.length) await sleep(800);
    }

    const dislikedAudios = [];
    for (let i = 0; i < dislikedIds.length; i++) {
      sendSse(res, "status", {
        step: "downloading",
        message: `Downloading disliked track ${i + 1}/${dislikedIds.length}...`,
      });
      dislikedAudios.push(await downloadAudio(dislikedIds[i]));
      if (i + 1 < dislikedIds.length) await sleep(800);
    }

    sendSse(res, "status", {
      step: "synthesizing",
      message: "AI is listening to your reference tracks and building Core Taste DNA...",
    });

    const markdown = await provider.synthesizeOnboardingDna({
      likedAudios,
      dislikedAudios,
      userNotes: notes,
      language: config.language,
    });

    const saved = saveCoreDna(markdown);
    sendSse(res, "done", saved);
    res.end();
  } catch (err) {
    sendSse(res, "error", { message: err instanceof Error ? err.message : "Onboarding failed" });
    res.end();
  }
});

apiRouter.post("/evaluate", async (req, res) => {
  initSse(res);
  try {
    const { urls = [], playlistId, vibeId } = req.body as {
      urls?: string[];
      playlistId?: string;
      vibeId?: string;
    };
    const targetPlaylistId = playlistId || vibeId;
    const config = getConfig();
    const provider = getProvider(config);
    const dna = getCoreDna().content;
    const playlist = targetPlaylistId ? getPlaylist(targetPlaylistId) : null;
    const playlistProfile = playlist ? formatPlaylistProfile(playlist) : undefined;

    const videoIds = Array.from(
      new Set(urls.map(extractVideoId).filter((x): x is string => Boolean(x)))
    );

    if (videoIds.length === 0) {
      sendSse(res, "error", { message: "No valid YouTube URLs found." });
      res.end();
      return;
    }

    const results: TrackRecord[] = [];
    for (let i = 0; i < videoIds.length; i++) {
      const id = videoIds[i];
      sendSse(res, "status", {
        current: i + 1,
        total: videoIds.length,
        videoId: id,
        phase: "downloading",
      });
      const { audioPath, meta } = await downloadAudio(id);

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
        vibeContent: playlistProfile,
        language: config.language,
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
    }

    sendSse(res, "done", { tracks: results });
    res.end();
  } catch (err) {
    sendSse(res, "error", { message: err instanceof Error ? err.message : "Evaluation failed" });
    res.end();
  }
});

apiRouter.post("/hunt", async (req, res) => {
  initSse(res);
  try {
    const { playlistId, vibeId, prompt = "", targetCount = 5 } = req.body as {
      playlistId?: string;
      vibeId?: string;
      prompt?: string;
      targetCount?: number;
    };
    const targetPlaylistId = playlistId || vibeId;

    const config = getConfig();
    const provider = getProvider(config);
    const dna = getCoreDna().content;
    const playlist = targetPlaylistId ? getPlaylist(targetPlaylistId) : null;
    const playlistProfile = formatPlaylistProfile(playlist);
    const history = getHistory();
    const seenIds = new Set(history.map((h) => h.videoId));

    sendSse(res, "status", { phase: "queries", message: "Generating search queries from your DNA..." });
    const queries = await provider.generateSearchQueries({
      coreDna: dna,
      vibeContent: playlistProfile,
      userPrompt: prompt,
      excludeTitles: history.slice(0, 25).map((h) => h.title),
      isExplore: Boolean(playlist?.isExplore),
      language: config.language,
    });

    sendSse(res, "status", {
      phase: "searching",
      queries,
      message: "Searching YouTube candidates...",
    });

    const rawCandidates = await searchYouTube(queries, 4);
    const candidates = rawCandidates.filter((c) => !seenIds.has(c.videoId)).slice(0, 10);

    if (candidates.length === 0) {
      sendSse(res, "error", { message: "No fresh YouTube candidates found. Try adjusting your prompt or playlist profile." });
      res.end();
      return;
    }

    const accepted: TrackRecord[] = [];
    const dropped: Array<{ title: string; score: number; reason: string }> = [];

    for (let i = 0; i < candidates.length && accepted.length < targetCount; i++) {
      const c = candidates[i];
      try {
        sendSse(res, "status", {
          phase: "auditioning",
          index: i + 1,
          poolSize: candidates.length,
          acceptedCount: accepted.length,
          targetCount,
          title: c.title,
        });

        const { audioPath, meta } = await downloadAudio(c.videoId, c);
        const evaluation = await provider.evaluateAudio({
          audioPath,
          meta,
          coreDna: dna,
          vibeContent: playlistProfile || undefined,
          language: config.language,
        });

        const record: TrackRecord = {
          ...meta,
          playlistId: playlist?.id,
          evaluation,
          evaluatedAt: new Date().toISOString(),
        };
        upsertHistoryTrack(record);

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
        } else {
          accepted.push(record);
          sendSse(res, "track", record);
        }
      } catch {
        // skip single broken candidate
      }
    }

    sendSse(res, "done", { tracks: accepted, dropped });
    res.end();
  } catch (err) {
    sendSse(res, "error", { message: err instanceof Error ? err.message : "Hunt failed" });
    res.end();
  }
});

apiRouter.post("/rate", async (req, res) => {
  const { videoId, userScore, userNote = "" } = req.body as {
    videoId?: string;
    userScore?: number;
    userNote?: string;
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

  if (isApiConfigured(config)) {
    try {
      const provider = getProvider(config);
      const dna = getCoreDna().content;
      const evolved = await provider.evolveDnaFromRating({
        coreDna: dna,
        track: existing,
        userScore,
        userNote,
        language: config.language,
      });
      learnedInsight = evolved.learnedInsight;
      if (evolved.shouldUpdate && evolved.updatedCoreDna.trim()) {
        saveCoreDna(evolved.updatedCoreDna);
        dnaUpdated = true;
      }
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
  const { message, playlistId, vibeId } = req.body as {
    message?: string;
    playlistId?: string;
    vibeId?: string;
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
    const targetId = playlistId || vibeId;
    const playlist = targetId ? getPlaylist(targetId) : null;
    const playlistProfile = playlist ? formatPlaylistProfile(playlist) : undefined;
    const result = await provider.chat({
      messages: nextMessages,
      coreDna: dna,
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
