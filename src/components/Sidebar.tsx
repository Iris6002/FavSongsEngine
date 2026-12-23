import { Loader2 } from "lucide-react";
import { useState } from "react";
import { t } from "../i18n";
import { getPlaylistSwatch } from "../lib/palette";
import type { ActiveJobState, Language, Playlist, SystemStatus, ThemeMode } from "../types";
import {
  ActivityPulseIcon,
  BrandWaveIcon,
  CompassNeedleIcon,
  EvaluateScanIcon,
  GuideBookIcon,
  PlusSpringIcon,
  ProfileDocIcon,
  SettingsGearIcon,
  SparkleTwinkleIcon,
  StopSquareIcon,
  ThemeToggleIcon,
  VinylDiscIcon,
} from "./AnimatedIcons";
import { ScrambleText } from "./ScrambleText";

export type NavTab = "discover" | "evaluate" | "profile" | "settings" | "onboarding" | "playlist";

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  playlists: Playlist[];
  activePlaylistId: string;
  onSelectPlaylist: (id: string) => void;
  onOpenCreatePlaylist: () => void;
  language: Language;
  theme: ThemeMode;
  isPlaying?: boolean;
  activeJob?: ActiveJobState | null;
  onboardingRevealing?: boolean;
  onCancelActiveJob?: () => void;
  onToggleTheme: () => void;
  onOpenGuide: () => void;
  status: SystemStatus | null;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  playlists,
  activePlaylistId,
  onSelectPlaylist,
  onOpenCreatePlaylist,
  language,
  theme,
  isPlaying = false,
  activeJob = null,
  onboardingRevealing = false,
  onCancelActiveJob,
  onToggleTheme,
  onOpenGuide,
  status,
}: SidebarProps) {
  const L = t(language);
  const isDesktop = Boolean(window.favSongsDesktop?.isDesktop);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const navItems: Array<{ id: NavTab; label: string }> = [
    { id: "discover", label: L.navDiscover },
    { id: "evaluate", label: L.navEvaluate },
    { id: "profile", label: L.navProfile },
    { id: "settings", label: L.navSettings },
  ];

  const renderNavIcon = (id: NavTab, active: boolean, hovered: boolean) => {
    const colorClass = active ? "text-[var(--accent)]" : "text-[var(--text-muted)]";
    const cls = `h-4 w-4 transition-colors ${colorClass}`;
    if (id === "discover") return <CompassNeedleIcon hovered={hovered} className={cls} />;
    if (id === "evaluate") return <EvaluateScanIcon hovered={hovered} className={cls} />;
    if (id === "profile") return <ProfileDocIcon hovered={hovered} className={cls} />;
    return <SettingsGearIcon hovered={hovered} className={cls} />;
  };

  const statusLoading = status === null;
  const toolsOk = Boolean(status?.ytDlp.available && status?.ffmpeg.available);
  const ready = Boolean(toolsOk && status?.apiConfigured);

  const themeLabel = theme === "light" ? L.themeDark : L.themeLight;
  const statusLabel = statusLoading
    ? language === "vi"
      ? "Đang kiểm tra..."
      : "Checking..."
    : !toolsOk
    ? L.systemMissingTools
    : !status?.apiConfigured
    ? L.systemMissingKey
    : L.systemReady;

  return (
    <aside
      className={`liquid-surface theme-smooth flex w-60 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-3.5 pb-4 ${
        isDesktop ? "pt-3" : "pt-5"
      }`}
    >
      <div
        onMouseEnter={() => setHoveredKey("brand")}
        onMouseLeave={() => setHoveredKey((k) => (k === "brand" ? null : k))}
        className="mb-6 flex items-center gap-2.5 px-2"
      >
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm">
          <BrandWaveIcon
            hovered={hoveredKey === "brand"}
            active={isPlaying}
            className="h-4 w-4"
          />
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-between gap-1.5">
          <span className="truncate text-sm font-semibold tracking-tight text-[var(--text-primary)]">
            FavSongsEngine
          </span>
          <span className="shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-muted)]">
            v{typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "0.2.1"}
          </span>
        </div>
      </div>

      <nav className="space-y-1">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          const hovered = hoveredKey === `nav-${item.id}`;
          return (
            <button
              key={item.id}
              data-tour={item.id === "profile" ? "nav-profile" : undefined}
              onClick={() => onSelectTab(item.id)}
              onMouseEnter={() => setHoveredKey(`nav-${item.id}`)}
              onMouseLeave={() => setHoveredKey((k) => (k === `nav-${item.id}` ? null : k))}
              className={`btn-tactile flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium ${
                active
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              {renderNavIcon(item.id, active, hovered)}
              <ScrambleText text={item.label} />
            </button>
          );
        })}
      </nav>

      {(() => {
        const showOnboardingBtn =
          !status?.hasCoreDna || activeJob?.kind === "onboarding" || onboardingRevealing;
        return (
          <div
            className={`overflow-hidden transition-all duration-300 ease-out ${
              showOnboardingBtn ? "mt-3 max-h-14 opacity-100" : "mt-0 max-h-0 opacity-0 pointer-events-none"
            }`}
          >
            <button
              data-tour={showOnboardingBtn ? "sidebar-onboarding" : undefined}
              onClick={() => onSelectTab("onboarding")}
              onMouseEnter={() => setHoveredKey("onboarding")}
              onMouseLeave={() => setHoveredKey((k) => (k === "onboarding" ? null : k))}
              className="btn-tactile flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-3 py-2 text-xs font-medium text-[var(--accent)] hover:opacity-90"
            >
              {activeJob?.kind === "onboarding" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <SparkleTwinkleIcon hovered={hoveredKey === "onboarding"} className="h-3.5 w-3.5" />
              )}
              <ScrambleText
                text={
                  activeJob?.kind === "onboarding"
                    ? language === "vi"
                      ? "Đang thiết lập gu..."
                      : "Building taste..."
                    : onboardingRevealing
                    ? language === "vi"
                      ? "Xem hồ sơ vừa tạo ✨"
                      : "View new profile ✨"
                    : L.navOnboarding
                }
              />
            </button>
          </div>
        );
      })()}

      <div
        data-tour="sidebar-playlists"
        className="mt-6 flex min-h-0 flex-1 flex-col border-t border-[var(--border-subtle)] pt-4"
      >
        <div className="mb-2 flex items-center justify-between px-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <ScrambleText text={L.playlistsSection} />
          </span>
          <button
            onClick={onOpenCreatePlaylist}
            onMouseEnter={() => setHoveredKey("add-header")}
            onMouseLeave={() => setHoveredKey((k) => (k === "add-header" ? null : k))}
            title={L.newPlaylist}
            className="btn-tactile flex h-6 w-6 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <PlusSpringIcon hovered={hoveredKey === "add-header"} className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto pr-0.5">
          {playlists.length === 0 ? (
            <button
              onClick={onOpenCreatePlaylist}
              onMouseEnter={() => setHoveredKey("add-empty")}
              onMouseLeave={() => setHoveredKey((k) => (k === "add-empty" ? null : k))}
              className="btn-tactile flex w-full items-center gap-2 rounded-xl border border-dashed border-[var(--border-strong)] px-3 py-2.5 text-left text-xs text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
            >
              <PlusSpringIcon
                hovered={hoveredKey === "add-empty"}
                className="h-3.5 w-3.5 text-[var(--accent)]"
              />
              <ScrambleText text={L.newPlaylist} />
            </button>
          ) : (
            playlists.map((p) => {
              const selected = activeTab === "playlist" && p.id === activePlaylistId;
              const swatch = getPlaylistSwatch(p.color);
              const isPlaylistBusy = activeJob?.playlistId === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => onSelectPlaylist(p.id)}
                  className={`btn-tactile flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-[13px] ${
                    selected
                      ? "bg-[var(--bg-surface)] font-medium text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    {isPlaylistBusy ? (
                      <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[var(--accent)]" />
                    ) : (
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: swatch.hex }}
                      />
                    )}
                    <span className="truncate">{p.name}</span>
                  </span>
                  <span className="ml-2 shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]">
                    {p.tracks.length}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      <div
        data-tour="sidebar-footer"
        className="mt-auto space-y-2 border-t border-[var(--border-subtle)] pt-3 pb-1"
      >
        {activeJob && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-2.5 py-2 text-[11px]">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--accent)]">
                <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                <span className="truncate">
                  {activeJob.kind === "onboarding"
                    ? language === "vi"
                      ? "Đang tạo gu gốc"
                      : "Building DNA"
                    : activeJob.kind === "playlist_dna"
                    ? language === "vi"
                      ? `ADN: ${activeJob.playlistName || "Playlist"}`
                      : `DNA: ${activeJob.playlistName || "Playlist"}`
                    : activeJob.kind === "evaluate"
                    ? language === "vi"
                      ? "Đang chấm link"
                      : "Evaluating"
                    : activeJob.playlistName
                    ? language === "vi"
                      ? `Đang tìm: ${activeJob.playlistName}`
                      : `Hunting: ${activeJob.playlistName}`
                    : language === "vi"
                    ? "Đang tìm nhạc"
                    : "Discovering"}
                </span>
              </div>
              {activeJob.status && (
                <div className="mt-0.5 truncate text-[10px] text-[var(--text-secondary)]">
                  {activeJob.status}
                </div>
              )}
            </div>
            {onCancelActiveJob && (
              <button
                onClick={onCancelActiveJob}
                onMouseEnter={() => setHoveredKey("stop-job")}
                onMouseLeave={() => setHoveredKey((k) => (k === "stop-job" ? null : k))}
                title={language === "vi" ? "Dừng tác vụ đang chạy" : "Stop running task"}
                className="btn-tactile inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E05A47]/40 bg-[#E05A47]/15 px-2 py-1 text-[10px] font-semibold text-[#C44432] hover:bg-[#E05A47]/25 dark:text-[#F07D6C]"
              >
                <StopSquareIcon hovered={hoveredKey === "stop-job"} className="h-2.5 w-2.5" />
                {language === "vi" ? "Dừng" : "Stop"}
              </button>
            )}
          </div>
        )}

        {status?.apiConfigured && status.usage && (
          <button
            onClick={() => onSelectTab("settings")}
            onMouseEnter={() => setHoveredKey("usage")}
            onMouseLeave={() => setHoveredKey((k) => (k === "usage" ? null : k))}
            title={
              status.usage.audioSecondsSavedToday > 0
                ? language === "vi"
                  ? `Đã tiết kiệm ${status.usage.audioSecondsSavedToday}s audio hôm nay`
                  : `Saved ${status.usage.audioSecondsSavedToday}s of audio today`
                : undefined
            }
            className="btn-tactile flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              <ActivityPulseIcon hovered={hoveredKey === "usage"} className="h-3 w-3 shrink-0 text-[#4E8B6E]" />
              <span className="truncate font-mono tabular-nums">
                {status.usage.requestsToday} req ·{" "}
                {status.usage.totalTokensToday >= 1000
                  ? `${(status.usage.totalTokensToday / 1000).toFixed(1)}k`
                  : status.usage.totalTokensToday}{" "}
                tok
              </span>
            </span>
            {(status.usage.cooldownModels.length > 0 || status.usage.requestsLastMinute > 0) && (
              <span
                className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-medium tabular-nums ${
                  status.usage.cooldownModels.length > 0
                    ? "bg-[#D98A2B]/15 text-[#A86619] dark:text-[#E8A756]"
                    : "bg-[var(--bg-muted)] text-[var(--text-muted)]"
                }`}
              >
                {status.usage.cooldownModels.length > 0
                  ? `${status.usage.cooldownModels[0].retryAfterSec}s`
                  : `RPM ${status.usage.requestsLastMinute}`}
              </span>
            )}
          </button>
        )}

        <div className="flex items-center gap-1.5">
          <button
            onClick={onToggleTheme}
            onMouseEnter={() => setHoveredKey("theme")}
            onMouseLeave={() => setHoveredKey((k) => (k === "theme" ? null : k))}
            className="btn-tactile flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ThemeToggleIcon
              theme={theme}
              hovered={hoveredKey === "theme"}
              className="h-3.5 w-3.5"
            />
            <ScrambleText text={themeLabel} />
          </button>

          {isDesktop && (
            <div className="group relative">
              <button
                data-tour="sidebar-widget-btn"
                onClick={() => window.favSongsDesktop?.toggleWidget()}
                onMouseEnter={() => setHoveredKey("widget")}
                onMouseLeave={() => setHoveredKey((k) => (k === "widget" ? null : k))}
                aria-label={L.toggleWidget}
                className="btn-tactile flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--accent)]"
              >
                <VinylDiscIcon hovered={hoveredKey === "widget"} className="h-4 w-4" />
              </button>
              <div className="pointer-events-none absolute right-0 bottom-full mb-2 translate-y-1 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] opacity-0 shadow-lg transition-all duration-150 group-hover:translate-y-0 group-hover:opacity-100">
                <ScrambleText
                  text={language === "vi" ? "Bật / Tắt Vinyl Widget" : "Toggle Vinyl Widget"}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 px-1 py-0.5">
          <div className="flex min-w-0 items-center gap-2 text-[11px] text-[var(--text-muted)]">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                ready ? "bg-[#4E8B6E]" : "bg-[#D98A2B]"
              }`}
            />
            <span className="truncate">
              <ScrambleText text={statusLabel} />
            </span>
          </div>

          <div className="group relative shrink-0">
            <button
              onClick={onOpenGuide}
              onMouseEnter={() => setHoveredKey("guide")}
              onMouseLeave={() => setHoveredKey((k) => (k === "guide" ? null : k))}
              className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--accent)]"
            >
              <GuideBookIcon hovered={hoveredKey === "guide"} className="h-3 w-3" />
              <ScrambleText text={language === "vi" ? "Hướng dẫn" : "Tutorial"} />
            </button>
            <div className="pointer-events-none absolute right-0 bottom-full mb-2 translate-y-1 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] opacity-0 shadow-lg transition-all duration-150 group-hover:translate-y-0 group-hover:opacity-100">
              <ScrambleText
                text={language === "vi" ? "Xem lại hướng dẫn sử dụng" : "Replay tutorial"}
              />
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
