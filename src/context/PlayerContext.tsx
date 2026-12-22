import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { streamSsePost } from "../lib/sse";
import type { Language, Playlist, ThemeMode, TrackRecord } from "../types";

interface PlayerContextValue {
  currentTrack: TrackRecord | null;
  queue: TrackRecord[];
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  hasNext: boolean;
  hasPrev: boolean;
  playTrack: (track: TrackRecord, seekSec?: number, newQueue?: TrackRecord[]) => void;
  setQueue: (tracks: TrackRecord[]) => void;
  playNext: () => void;
  playPrev: () => void;
  togglePlay: () => void;
  seekTo: (sec: number) => void;
  setVolume: (vol: number) => void;
  syncDesktopMeta: (meta: {
    playlists: Playlist[];
    activePlaylistId: string;
    language: Language;
    theme: ThemeMode;
    onSelectPlaylist: (id: string) => void;
    onPlaylistsChanged: () => void;
  }) => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

const ZERO_BINS = Array.from({ length: 16 }, () => 0);

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const pendingSeekRef = useRef<number | null>(null);

  const [currentTrack, setCurrentTrack] = useState<TrackRecord | null>(null);
  const [queue, setQueue] = useState<TrackRecord[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(() => {
    try {
      const saved = localStorage.getItem("favsongs_volume_v1");
      if (saved !== null) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return 0.1;
  });
  const [bins, setBins] = useState<number[]>(ZERO_BINS);
  const [hunting, setHunting] = useState(false);
  const [huntStatus, setHuntStatus] = useState("");
  const [toast, setToast] = useState<string | undefined>(undefined);

  const metaRef = useRef<{
    playlists: Playlist[];
    activePlaylistId: string;
    language: Language;
    theme: ThemeMode;
    onSelectPlaylist: (id: string) => void;
    onPlaylistsChanged: () => void;
  }>({
    playlists: [],
    activePlaylistId: "",
    language: "vi",
    theme: "light",
    onSelectPlaylist: () => {},
    onPlaylistsChanged: () => {},
  });

  const currentTrackRef = useRef<TrackRecord | null>(null);
  const queueRef = useRef<TrackRecord[]>([]);
  const completedSignaledRef = useRef<Set<string>>(new Set());
  currentTrackRef.current = currentTrack;
  queueRef.current = queue;

  const sendBehaviorSignal = (payload: {
    kind: "listen_complete" | "early_skip";
    track: TrackRecord;
    listenRatio?: number;
    listenedSec?: number;
  }) => {
    void fetch("/api/signals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: payload.kind,
        videoId: payload.track.videoId,
        title: payload.track.title,
        channel: payload.track.channel,
        predictedScore: payload.track.evaluation?.predictedScore,
        listenRatio: payload.listenRatio,
        listenedSec: payload.listenedSec,
      }),
    }).catch(() => {});
  };

  const ensureAudioGraph = () => {
    const audio = audioRef.current;
    if (!audio || audioCtxRef.current) return;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
    } catch {
      // fallback if Web Audio unavailable
    }
  };

  useEffect(() => {
    const audio = new Audio();
    audio.crossOrigin = "anonymous";
    audio.volume = volume;
    audioRef.current = audio;

    const onTime = () => {
      const t = audio.currentTime || 0;
      setCurrentTime(t);
      const cur = currentTrackRef.current;
      const dur = audio.duration || cur?.durationSec || 0;
      if (
        cur &&
        dur >= 45 &&
        t / dur >= 0.7 &&
        !completedSignaledRef.current.has(cur.videoId)
      ) {
        completedSignaledRef.current.add(cur.videoId);
        sendBehaviorSignal({
          kind: "listen_complete",
          track: cur,
          listenRatio: Math.min(1, t / dur),
          listenedSec: Math.round(t),
        });
      }
    };
    const onMeta = () => {
      setDuration(audio.duration || 0);
      if (pendingSeekRef.current !== null) {
        audio.currentTime = pendingSeekRef.current;
        pendingSeekRef.current = null;
      }
    };
    const onPlay = () => {
      setIsPlaying(true);
      if (audioCtxRef.current?.state === "suspended") {
        void audioCtxRef.current.resume();
      }
    };
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      setIsPlaying(false);
      const q = queueRef.current;
      const cur = currentTrackRef.current;
      if (cur && q.length > 0) {
        const idx = q.findIndex((t) => t.videoId === cur.videoId);
        if (idx >= 0 && idx + 1 < q.length) {
          playTrackInternal(q[idx + 1]);
        }
      }
    };

    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);

    return () => {
      audio.pause();
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
    };
  }, []);

  const playTrackInternal = (track: TrackRecord, seekSec?: number, newQueue?: TrackRecord[]) => {
    const audio = audioRef.current;
    if (!audio) return;
    ensureAudioGraph();
    if (newQueue) {
      setQueue(newQueue);
    } else if (!queueRef.current.some((t) => t.videoId === track.videoId)) {
      setQueue((prev) => [track, ...prev]);
    }

    const isSame = currentTrackRef.current?.videoId === track.videoId;
    if (!isSame) {
      const prev = currentTrackRef.current;
      const playedSec = audio.currentTime || 0;
      const prevDur = audio.duration || prev?.durationSec || 0;
      if (
        prev &&
        prevDur > 60 &&
        playedSec >= 3 &&
        playedSec <= 15 &&
        !completedSignaledRef.current.has(prev.videoId)
      ) {
        sendBehaviorSignal({
          kind: "early_skip",
          track: prev,
          listenRatio: playedSec / prevDur,
          listenedSec: Math.round(playedSec),
        });
      }
      setCurrentTrack(track);
      pendingSeekRef.current = typeof seekSec === "number" ? seekSec : null;
      audio.src = `/api/audio/${track.videoId}`;
      audio.load();
      void audio.play().catch(() => {});
    } else {
      if (typeof seekSec === "number") {
        audio.currentTime = seekSec;
      }
      if (audio.paused) {
        void audio.play().catch(() => {});
      } else if (typeof seekSec !== "number") {
        audio.pause();
      }
    }
  };

  const currentIdx = currentTrack
    ? queue.findIndex((t) => t.videoId === currentTrack.videoId)
    : -1;
  const hasPrev = currentIdx > 0;
  const hasNext = currentIdx >= 0 && currentIdx + 1 < queue.length;

  const playNext = () => {
    if (!currentTrack) return;
    const idx = queueRef.current.findIndex((t) => t.videoId === currentTrack.videoId);
    if (idx >= 0 && idx + 1 < queueRef.current.length) {
      playTrackInternal(queueRef.current[idx + 1]);
    }
  };

  const playPrev = () => {
    if (!currentTrack) return;
    const idx = queueRef.current.findIndex((t) => t.videoId === currentTrack.videoId);
    if (idx > 0) {
      playTrackInternal(queueRef.current[idx - 1]);
    }
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !currentTrackRef.current) return;
    ensureAudioGraph();
    if (audio.paused) {
      void audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  };

  const seekTo = (sec: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Math.max(0, sec);
  };

  const setVolume = (vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setVolumeState(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
    try {
      localStorage.setItem("favsongs_volume_v1", String(clamped));
    } catch {
      // ignore storage errors
    }
  };

  const syncDesktopMeta: PlayerContextValue["syncDesktopMeta"] = (meta) => {
    metaRef.current = meta;
  };

  useEffect(() => {
    if (!isPlaying) {
      setBins(ZERO_BINS);
      return;
    }
    const freqData = new Uint8Array(32);
    const timer = setInterval(() => {
      if (analyserRef.current) {
        analyserRef.current.getByteFrequencyData(freqData);
        const next: number[] = [];
        for (let i = 0; i < 16; i++) {
          next.push(Math.min(1, (freqData[i] || 0) / 220));
        }
        setBins(next);
      }
    }, 55);
    return () => clearInterval(timer);
  }, [isPlaying]);

  useEffect(() => {
    if (!window.favSongsDesktop?.isDesktop) return;
    window.favSongsDesktop.sendAudioState({
      currentTrack,
      isPlaying,
      currentTime,
      duration,
      bins,
      hasNext,
      hasPrev,
      hunting,
      huntStatus,
      playlists: metaRef.current.playlists.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        isExplore: p.isExplore,
      })),
      activePlaylistId: metaRef.current.activePlaylistId,
      language: metaRef.current.language,
      theme: metaRef.current.theme,
      toast,
    });
  }, [
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    bins,
    hasNext,
    hasPrev,
    hunting,
    huntStatus,
    toast,
  ]);

  useEffect(() => {
    if (!window.favSongsDesktop?.isDesktop) return;
    return window.favSongsDesktop.onWidgetCommand(async (cmd) => {
      if (cmd.type === "togglePlay") {
        togglePlay();
      } else if (cmd.type === "next") {
        playNext();
      } else if (cmd.type === "prev") {
        playPrev();
      } else if (cmd.type === "selectPlaylist" && cmd.payload?.playlistId) {
        metaRef.current.onSelectPlaylist(cmd.payload.playlistId);
      } else if (cmd.type === "quickRate" && currentTrackRef.current) {
        const track = currentTrackRef.current;
        const score = cmd.payload?.score ?? 9;
        await fetch("/api/rate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            videoId: track.videoId,
            userScore: score,
            userNote: score >= 8 ? "Widget 9★" : "Widget Skip 3★",
          }),
        });
        if (score >= 8) {
          const targetId =
            metaRef.current.activePlaylistId || metaRef.current.playlists[0]?.id;
          if (targetId) {
            await fetch(`/api/playlists/${targetId}/tracks`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(track),
            });
            metaRef.current.onPlaylistsChanged();
            setToast(
              metaRef.current.language === "vi" ? "Đã lưu Playlist" : "Saved to Playlist"
            );
          } else {
            setToast(
              metaRef.current.language === "vi" ? "Đã lưu đánh giá (9★)" : "Saved rating (9★)"
            );
          }
        } else {
          setToast(metaRef.current.language === "vi" ? "Đã lọc & qua bài" : "Filtered & skipped");
          playNext();
        }
        setTimeout(() => setToast(undefined), 2400);
      } else if (cmd.type === "quickHunt") {
        if (hunting) return;
        setHunting(true);
        setHuntStatus(metaRef.current.language === "vi" ? "Đang tìm..." : "Searching...");
        const found: TrackRecord[] = [];
        try {
          await streamSsePost(
            "/api/hunt",
            {
              playlistId: metaRef.current.activePlaylistId || undefined,
              prompt: "",
              targetCount: 5,
            },
            (event, data) => {
              if (event === "status") {
                if (data.phase === "auditioning") {
                  setHuntStatus(`${data.acceptedCount}/${data.targetCount} · ${String(data.title || "")}`);
                } else if (data.message) {
                  setHuntStatus(String(data.message));
                }
              } else if (event === "track") {
                const tr = data as unknown as TrackRecord;
                found.push(tr);
                if (found.length === 1) {
                  playTrackInternal(tr, 0, [tr]);
                } else {
                  setQueue([...found]);
                }
              } else if (event === "error") {
                setToast(String(data.message || "Hunt error"));
                setTimeout(() => setToast(undefined), 3000);
              }
            }
          );
        } finally {
          setHunting(false);
          setHuntStatus("");
        }
      }
    });
  }, [hunting]);

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        queue,
        isPlaying,
        currentTime,
        duration,
        volume,
        hasNext,
        hasPrev,
        playTrack: playTrackInternal,
        setQueue,
        playNext,
        playPrev,
        togglePlay,
        seekTo,
        setVolume,
        syncDesktopMeta,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used within PlayerProvider");
  return ctx;
}
