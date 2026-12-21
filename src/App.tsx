import { useEffect, useRef, useState } from "react";
import { AmbientBackdrop } from "./components/AmbientBackdrop";
import { BottomPlayer } from "./components/BottomPlayer";
import { CreatePlaylistModal } from "./components/CreatePlaylistModal";
import { Sidebar, type NavTab } from "./components/Sidebar";
import { GUIDE_STORAGE_KEY, WelcomeGuideModal } from "./components/WelcomeGuideModal";
import { PlayerProvider, usePlayer } from "./context/PlayerContext";
import { getPlaylistSwatch } from "./lib/palette";
import type { Language, Playlist, SystemStatus, ThemeMode, TrackRecord } from "./types";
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
  const [onboardingBusy, setOnboardingBusy] = useState(false);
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

  const refreshAll = async () => {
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

    if (!st.hasCoreDna) {
      setActiveTab("onboarding");
    }
    if (pl.length === 0) {
      setActivePlaylistId("");
    } else if (!pl.some((p) => p.id === activePlaylistId)) {
      setActivePlaylistId(pl[0].id);
    }
  };

  useEffect(() => {
    void refreshAll();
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
          onboardingBusy={onboardingBusy}
          onToggleTheme={() => void handleChangeTheme(theme === "light" ? "dark" : "light")}
          onOpenGuide={() => setGuideOpen(true)}
          status={status}
        />

        <main className="flex-1 overflow-y-auto px-8 py-8">
          <div className={activeTab === "onboarding" ? "animate-view-enter" : "hidden"}>
            <OnboardingView
              language={language}
              onBusyChange={(busy) => setOnboardingBusy(busy)}
              onComplete={async () => {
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
              playlists={playlists}
              activePlaylistId={activePlaylistId}
              onSelectPlaylistId={setActivePlaylistId}
              onOpenCreatePlaylist={() => setCreateModalOpen(true)}
              onAddToPlaylist={handleAddToPlaylist}
            />
          </div>

          <div className={activeTab === "evaluate" ? "animate-view-enter" : "hidden"}>
            <EvaluateView
              language={language}
              activePlaylistId={activePlaylistId}
              playlists={playlists}
              onAddToPlaylist={handleAddToPlaylist}
              onOpenCreatePlaylist={() => setCreateModalOpen(true)}
            />
          </div>

          {activeTab === "playlist" && activePlaylist && (
            <div key={viewKey} className="animate-view-enter">
              <PlaylistDetailView
                language={language}
                playlist={activePlaylist}
                allPlaylists={playlists}
                onRefresh={refreshAll}
                onAddToPlaylist={handleAddToPlaylist}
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
          void refreshAll();
          setActivePlaylistId(created.id);
          setActiveTab("playlist");
        }}
      />

      <WelcomeGuideModal
        open={guideOpen}
        language={language}
        onClose={() => setGuideOpen(false)}
        onOpenSettings={() => setActiveTab("settings")}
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
