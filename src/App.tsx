import { useEffect, useRef, useState } from "react";
import { AmbientBackdrop } from "./components/AmbientBackdrop";
import { BottomPlayer } from "./components/BottomPlayer";
import { CreatePlaylistModal } from "./components/CreatePlaylistModal";
import { Sidebar, type NavTab } from "./components/Sidebar";
import { GUIDE_STORAGE_KEY, WelcomeGuideModal } from "./components/WelcomeGuideModal";
import { PlayerProvider, usePlayer } from "./context/PlayerContext";
import { getPlaylistSwatch } from "./lib/palette";
import { streamSsePost } from "./lib/sse";
import type { ActiveJobState, Language, Playlist, SystemStatus, ThemeMode, TrackRecord, UsageSnapshot } from "./types";
import { ChatProfileView } from "./views/ChatProfileView";
import { DiscoverView } from "./views/DiscoverView";
import { EvaluateView } from "./views/EvaluateView";
import { OnboardingView } from "./views/OnboardingView";
import { PlaylistDetailView } from "./views/PlaylistDetailView";
import { SettingsView } from "./views/SettingsView";

function AppShell() {
  const [activeTab, setActiveTab] = useState<NavTab>("discover");
  const [language, setLanguage] = useState<Language>("vi");
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [activePlaylistId, setActivePlaylistId] = useState<string>("");
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(() => {
    try {
      return !localStorage.getItem(GUIDE_STORAGE_KEY);
    } catch {
      return false;
    }
  });
  const [activeJob, setActiveJob] = useState<ActiveJobState | null>(null);
  const [onboardingRevealing, setOnboardingRevealing] = useState(false);
  const [playlistHunts, setPlaylistHunts] = useState<
    Record<
      string,
      {
        hunting: boolean;
        statusText: string;
        tracks: TrackRecord[];
        previousTracks: TrackRecord[];
        dropped: Array<{ title: string; score: number; reason: string }>;
        error: string;
      }
    >
  >({});
  const [playlistTabs, setPlaylistTabs] = useState<
    Record<string, "tracks" | "hunt" | "profile">
  >({});
  const playlistHuntAbortRef = useRef<AbortController | null>(null);
  const activeTabRef = useRef<NavTab>(activeTab);
  activeTabRef.current = activeTab;
  const { syncDesktopMeta, isPlaying } = usePlayer();
  const prevThemeRef = useRef<ThemeMode | null>(null);
  const themeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (themeTimerRef.current) {
      clearTimeout(themeTimerRef.current);
      themeTimerRef.current = null;
    }

    const prev = prevThemeRef.current;
    prevThemeRef.current = theme;

    // On initial load, apply directly without bridge flash
    if (prev === null || prev === theme) {
      root.classList.remove("theme-mid");
      root.classList.toggle("dark", theme === "dark");
      return;
    }

    // Eye-comfort mid-tone bridge when transitioning between Dark and Light
    // Slightly longer bridge on Dark -> Light so eyes adapt gently in dark rooms
    const bridgeMs = prev === "dark" && theme === "light" ? 260 : 180;
    root.classList.remove("dark");
    root.classList.add("theme-mid");

    themeTimerRef.current = setTimeout(() => {
      root.classList.remove("theme-mid");
      root.classList.toggle("dark", theme === "dark");
      themeTimerRef.current = null;
    }, bridgeMs);

    return () => {
      if (themeTimerRef.current) {
        clearTimeout(themeTimerRef.current);
        themeTimerRef.current = null;
      }
    };
  }, [theme]);

  const refreshAll = async (isInitial = false) => {
    const [statusRes, playlistsRes, configRes] = await Promise.all([
      fetch("/api/system/status"),
      fetch("/api/playlists"),
      fetch("/api/config"),
    ]);
    const st = (await statusRes.json()) as SystemStatus;
    const pl = (await playlistsRes.json()) as Playlist[];
    const cfg = (await configRes.json()) as { language: Language; theme?: ThemeMode };

    setStatus(st);
    setPlaylists(pl);
    setLanguage(cfg.language || "vi");
    setTheme(cfg.theme || "light");

    if (isInitial && !st.hasCoreDna) {
      setActiveTab("onboarding");
    }
    if (pl.length === 0) {
      setActivePlaylistId("");
    } else if (!pl.some((p) => p.id === activePlaylistId)) {
      setActivePlaylistId(pl[0].id);
    }
  };

  useEffect(() => {
    void refreshAll(true);
  }, []);

  useEffect(() => {
    syncDesktopMeta({
      playlists,
      activePlaylistId,
      language,
      theme,
      onSelectPlaylist: setActivePlaylistId,
      onPlaylistsChanged: () => void refreshAll(),
    });
  }, [playlists, activePlaylistId, language, theme]);

  const handleToggleLanguage = async (lang: Language) => {
    setLanguage(lang);
    await fetch("/api/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language: lang }),
    });
  };

  const handleChangeTheme = async (nextTheme: ThemeMode) => {
    setTheme(nextTheme);
    await fetch("/api/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: nextTheme }),
    });
  };

  const handleAddToPlaylist = async (playlistId: string, track: TrackRecord) => {
    await fetch(`/api/playlists/${playlistId}/tracks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(track),
    });
    const res = await fetch("/api/playlists");
    setPlaylists((await res.json()) as Playlist[]);
  };

  const handleUsageUpdate = (usage: UsageSnapshot) => {
    setStatus((prev) => (prev ? { ...prev, usage } : prev));
  };

  const handleCancelActiveJob = () => {
    playlistHuntAbortRef.current?.abort();
    playlistHuntAbortRef.current = null;
    void fetch("/api/jobs/cancel", { method: "POST" });
    setActiveJob(null);
  };

  const handleStartPlaylistHunt = async (playlist: Playlist, prompt: string) => {
    if (activeJob) return;
    playlistHuntAbortRef.current?.abort();
    const controller = new AbortController();
    playlistHuntAbortRef.current = controller;

    const startText = language === "vi" ? "Đang tìm nhạc..." : "Hunting...";
    setPlaylistHunts((prev) => {
      const existing = prev[playlist.id];
      const archived = existing
        ? [
            ...existing.tracks,
            ...(existing.previousTracks || []).filter(
              (tr) => !existing.tracks.some((cur) => cur.videoId === tr.videoId)
            ),
          ].slice(0, 30)
        : [];
      return {
        ...prev,
        [playlist.id]: {
          hunting: true,
          statusText: startText,
          tracks: [],
          previousTracks: archived,
          dropped: [],
          error: "",
        },
      };
    });
    setActiveJob({
      kind: "hunt",
      status: startText,
      playlistId: playlist.id,
      playlistName: playlist.name,
    });

    try {
      await streamSsePost(
        "/api/hunt",
        { playlistId: playlist.id, prompt, targetCount: 5 },
        (event, data) => {
          if (event === "status") {
            const phase = String(data.phase || "");
            const nextText =
              phase === "auditioning"
                ? `${data.index}/${data.poolSize} · ${data.acceptedCount}/${data.targetCount} · ${data.title}`
                : String(data.message || "");
            setPlaylistHunts((prev) => ({
              ...prev,
              [playlist.id]: {
                ...(prev[playlist.id] || {
                  hunting: true,
                  tracks: [],
                  previousTracks: [],
                  dropped: [],
                  error: "",
                }),
                hunting: true,
                statusText: nextText,
              },
            }));
            setActiveJob({
              kind: "hunt",
              status: nextText,
              playlistId: playlist.id,
              playlistName: playlist.name,
            });
          } else if (event === "track") {
            const tr = data as unknown as TrackRecord;
            setPlaylistHunts((prev) => {
              const cur = prev[playlist.id] || {
                hunting: true,
                statusText: "",
                tracks: [],
                previousTracks: [],
                dropped: [],
                error: "",
              };
              return { ...prev, [playlist.id]: { ...cur, tracks: [...cur.tracks, tr] } };
            });
          } else if (event === "dropped") {
            const item = {
              title: String(data.title || ""),
              score: Number(data.score || 0),
              reason: String(data.reason || ""),
            };
            setPlaylistHunts((prev) => {
              const cur = prev[playlist.id] || {
                hunting: true,
                statusText: "",
                tracks: [],
                previousTracks: [],
                dropped: [],
                error: "",
              };
              return { ...prev, [playlist.id]: { ...cur, dropped: [...cur.dropped, item] } };
            });
          } else if (event === "usage") {
            handleUsageUpdate(data as unknown as UsageSnapshot);
          } else if (event === "error") {
            setPlaylistHunts((prev) => {
              const cur = prev[playlist.id] || {
                hunting: false,
                statusText: "",
                tracks: [],
                previousTracks: [],
                dropped: [],
                error: "",
              };
              return {
                ...prev,
                [playlist.id]: { ...cur, error: String(data.message || "Error") },
              };
            });
          }
        },
        controller.signal
      );
    } catch (err) {
      setPlaylistHunts((prev) => {
        const cur = prev[playlist.id] || {
          hunting: false,
          statusText: "",
          tracks: [],
          previousTracks: [],
          dropped: [],
          error: "",
        };
        return {
          ...prev,
          [playlist.id]: {
            ...cur,
            error: err instanceof Error ? err.message : "Hunt failed",
          },
        };
      });
    } finally {
      if (playlistHuntAbortRef.current === controller) {
        playlistHuntAbortRef.current = null;
      }
      setPlaylistHunts((prev) => {
        const cur = prev[playlist.id];
        if (!cur) return prev;
        return { ...prev, [playlist.id]: { ...cur, hunting: false } };
      });
      setActiveJob((prev) =>
        prev?.kind === "hunt" && prev.playlistId === playlist.id ? null : prev
      );
    }
  };

  const handleUpdatePlaylistHuntTrack = (playlistId: string, updated: TrackRecord) => {
    setPlaylistHunts((prev) => {
      const cur = prev[playlistId];
      if (!cur) return prev;
      return {
        ...prev,
        [playlistId]: {
          ...cur,
          tracks: cur.tracks.map((tr) => (tr.videoId === updated.videoId ? updated : tr)),
          previousTracks: (cur.previousTracks || []).map((tr) =>
            tr.videoId === updated.videoId ? updated : tr
          ),
        },
      };
    });
  };

  const handleClearPlaylistPreviousTracks = (playlistId: string) => {
    setPlaylistHunts((prev) => {
      const cur = prev[playlistId];
      if (!cur) return prev;
      return { ...prev, [playlistId]: { ...cur, previousTracks: [] } };
    });
  };

  const activePlaylist = playlists.find((p) => p.id === activePlaylistId) || null;
  const activeAccentHex = getPlaylistSwatch(activePlaylist?.color).hex;
  const viewKey = activeTab === "playlist" ? `playlist-${activePlaylistId}` : activeTab;

  const isDesktop = Boolean(window.favSongsDesktop?.isDesktop);
  const isMacDesktop =
    isDesktop &&
    typeof navigator !== "undefined" &&
    navigator.platform.toLowerCase().includes("mac");

  return (
    <div className="theme-smooth relative flex h-screen flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      <AmbientBackdrop accentHex={activeAccentHex} isPlaying={isPlaying} />

      {isMacDesktop && (
        <div
          className="relative z-30 h-8 w-full shrink-0 select-none"
          style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
        />
      )}

      <div className="relative z-10 flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          playlists={playlists}
          activePlaylistId={activePlaylistId}
          onSelectPlaylist={(id) => {
            setActivePlaylistId(id);
            setActiveTab("playlist");
          }}
          onOpenCreatePlaylist={() => setCreateModalOpen(true)}
          language={language}
          theme={theme}
          isPlaying={isPlaying}
          activeJob={activeJob}
          onboardingRevealing={onboardingRevealing}
          onCancelActiveJob={handleCancelActiveJob}
          onToggleTheme={() => void handleChangeTheme(theme === "light" ? "dark" : "light")}
          onOpenGuide={() => setGuideOpen(true)}
          status={status}
        />

        <main className="flex-1 overflow-y-auto px-8 py-8">
          <div className={activeTab === "onboarding" ? "animate-view-enter" : "hidden"}>
            <OnboardingView
              language={language}
              status={status}
              activeJob={activeJob}
              onJobChange={(job) => setActiveJob(job)}
              onUsageUpdate={handleUsageUpdate}
              onOpenSettings={() => setActiveTab("settings")}
              onRevealStart={() => {
                setOnboardingRevealing(true);
                void refreshAll();
              }}
              onFinishReveal={(target) => {
                setOnboardingRevealing(false);
                void refreshAll();
                setActiveTab(target);
              }}
              onComplete={async () => {
                setActiveJob(null);
                await refreshAll();
                if (activeTabRef.current === "onboarding") {
                  setActiveTab("discover");
                }
              }}
            />
          </div>

          <div className={activeTab === "discover" ? "animate-view-enter" : "hidden"}>
            <DiscoverView
              language={language}
              status={status}
              activeJob={activeJob}
              onJobChange={(job) => setActiveJob(job)}
              playlists={playlists}
              activePlaylistId={activePlaylistId}
              onSelectPlaylistId={setActivePlaylistId}
              onOpenCreatePlaylist={() => setCreateModalOpen(true)}
              onAddToPlaylist={handleAddToPlaylist}
              onUsageUpdate={handleUsageUpdate}
              onOpenSettings={() => setActiveTab("settings")}
              onOpenOnboarding={() => setActiveTab("onboarding")}
            />
          </div>

          <div className={activeTab === "evaluate" ? "animate-view-enter" : "hidden"}>
            <EvaluateView
              language={language}
              status={status}
              activeJob={activeJob}
              onJobChange={(job) => setActiveJob(job)}
              activePlaylistId={activePlaylistId}
              playlists={playlists}
              onAddToPlaylist={handleAddToPlaylist}
              onOpenCreatePlaylist={() => setCreateModalOpen(true)}
              onUsageUpdate={handleUsageUpdate}
              onOpenSettings={() => setActiveTab("settings")}
              onOpenOnboarding={() => setActiveTab("onboarding")}
            />
          </div>

          {activeTab === "playlist" && activePlaylist && (
            <div key={viewKey} className="animate-view-enter">
              <PlaylistDetailView
                language={language}
                status={status}
                activeJob={activeJob}
                onJobChange={(job) => setActiveJob(job)}
                playlist={activePlaylist}
                allPlaylists={playlists}
                activeSubTab={playlistTabs[activePlaylist.id] || (playlistHunts[activePlaylist.id]?.hunting ? "hunt" : "tracks")}
                onChangeSubTab={(nextSubTab) =>
                  setPlaylistTabs((prev) => ({ ...prev, [activePlaylist.id]: nextSubTab }))
                }
                huntState={playlistHunts[activePlaylist.id]}
                onStartHunt={(promptText) => void handleStartPlaylistHunt(activePlaylist, promptText)}
                onStopHunt={handleCancelActiveJob}
                onUpdateHuntTrack={(updated) => handleUpdatePlaylistHuntTrack(activePlaylist.id, updated)}
                onClearPreviousHuntTracks={() => handleClearPlaylistPreviousTracks(activePlaylist.id)}
                onRefresh={refreshAll}
                onAddToPlaylist={handleAddToPlaylist}
                onUsageUpdate={handleUsageUpdate}
                onOpenSettings={() => setActiveTab("settings")}
                onOpenOnboarding={() => setActiveTab("onboarding")}
                onDeleted={async () => {
                  await refreshAll();
                  setActiveTab("discover");
                }}
              />
            </div>
          )}

          {activeTab === "profile" && (
            <div key="profile" className="animate-view-enter">
              <ChatProfileView
                language={language}
                activeJob={activeJob}
                playlists={playlists}
                activePlaylistId={activePlaylistId}
                onRefreshPlaylists={() => void refreshAll()}
              />
            </div>
          )}

          {activeTab === "settings" && (
            <div key="settings" className="animate-view-enter">
              <SettingsView
                language={language}
                theme={theme}
                onChangeLanguage={(lang) => void handleToggleLanguage(lang)}
                onChangeTheme={(next) => void handleChangeTheme(next)}
                status={status}
                onUpdated={() => void refreshAll()}
              />
            </div>
          )}
        </main>
      </div>

      <BottomPlayer language={language} />

      <CreatePlaylistModal
        open={createModalOpen}
        language={language}
        onClose={() => setCreateModalOpen(false)}
        onCreated={(created) => {
          setPlaylists((prev) =>
            prev.some((p) => p.id === created.id) ? prev : [...prev, created]
          );
          setActivePlaylistId(created.id);
          setActiveTab("playlist");
          void refreshAll();
        }}
      />

      <WelcomeGuideModal
        open={guideOpen}
        language={language}
        theme={theme}
        activeTab={activeTab}
        status={status}
        onNavigateTab={setActiveTab}
        onClose={() => setGuideOpen(false)}
      />
    </div>
  );
}

export function App() {
  return (
    <PlayerProvider>
      <AppShell />
    </PlayerProvider>
  );
}
