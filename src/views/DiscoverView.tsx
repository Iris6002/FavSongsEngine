import { AlertTriangle, Loader2, ShieldX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  CompassNeedleIcon,
  PlusSpringIcon,
  SparkleTwinkleIcon,
  StopSquareIcon,
} from "../components/AnimatedIcons";
import { ScrambleText } from "../components/ScrambleText";
import { ScrollToTracksButton } from "../components/ScrollToTracksButton";
import { TasteProbeCard } from "../components/TasteProbeCard";
import { TrackCard } from "../components/TrackCard";
import { t } from "../i18n";
import { getPlaylistSwatch } from "../lib/palette";
import { streamSsePost } from "../lib/sse";
import type {
  ActiveJobState,
  CoreTasteProfile,
  Language,
  Playlist,
  SystemStatus,
  TrackRecord,
  UsageSnapshot,
} from "../types";

interface DiscoverViewProps {
  language: Language;
  status?: SystemStatus | null;
  activeJob?: ActiveJobState | null;
  onJobChange?: (job: ActiveJobState | null) => void;
  playlists: Playlist[];
  activePlaylistId: string;
  onSelectPlaylistId: (id: string) => void;
  onOpenCreatePlaylist: () => void;
  onAddToPlaylist: (playlistId: string, track: TrackRecord) => Promise<void>;
  onUsageUpdate?: (usage: UsageSnapshot) => void;
  onOpenSettings?: () => void;
  onOpenOnboarding?: () => void;
}

export function DiscoverView({
  language,
  status = null,
  activeJob = null,
  onJobChange,
  playlists,
  activePlaylistId,
  onSelectPlaylistId,
  onOpenCreatePlaylist,
  onAddToPlaylist,
  onUsageUpdate,
  onOpenSettings,
  onOpenOnboarding,
}: DiscoverViewProps) {
  const L = t(language);
  const [prompt, setPrompt] = useState("");
  const [hunting, setHunting] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [tracks, setTracks] = useState<TrackRecord[]>([]);
  const [previousTracks, setPreviousTracks] = useState<TrackRecord[]>([]);
  const [dropped, setDropped] = useState<Array<{ title: string; score: number; reason: string }>>([]);
  const [error, setError] = useState("");
  const [hoverBtn, setHoverBtn] = useState<"create-top" | "create-empty" | "hunt" | "stop" | null>(null);
  const [structuredProfile, setStructuredProfile] = useState<CoreTasteProfile | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { structured?: CoreTasteProfile | null } | null) => {
        if (d?.structured) setStructuredProfile(d.structured);
      })
      .catch(() => {});
  }, [status?.hasCoreDna]);

  const toolsOk = Boolean(status?.ytDlp.available && status?.ffmpeg.available);
  const ready = Boolean(toolsOk && status?.apiConfigured);
  const hasCoreDna = Boolean(status?.hasCoreDna);
  const otherJobRunning = Boolean(activeJob && !(activeJob.kind === "hunt" && !activeJob.playlistId));
  const canHunt = ready && hasCoreDna && !otherJobRunning && Boolean(activePlaylistId);

  const handleStop = () => {
    abortRef.current?.abort();
    void fetch("/api/jobs/cancel", { method: "POST" });
  };

  const handleHunt = async () => {
    if (!canHunt) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError("");
    if (tracks.length > 0) {
      setPreviousTracks((prev) => {
        const seen = new Set(tracks.map((tr) => tr.videoId));
        return [...tracks, ...prev.filter((tr) => !seen.has(tr.videoId))].slice(0, 30);
      });
    }
    setTracks([]);
    setDropped([]);
    setHunting(true);
    setStatusText(L.hunting);
    onJobChange?.({ kind: "hunt", status: L.hunting });

    try {
      await streamSsePost(
        "/api/hunt",
        { playlistId: activePlaylistId, prompt, targetCount: 5 },
        (event, data) => {
          if (event === "status") {
            const phase = String(data.phase || "");
            const nextText =
              phase === "auditioning"
                ? `${data.index}/${data.poolSize} · ${data.acceptedCount}/${data.targetCount} · ${data.title}`
                : String(data.message || "");
            setStatusText(nextText);
            onJobChange?.({ kind: "hunt", status: nextText });
          } else if (event === "track") {
            setTracks((prev) => [...prev, data as unknown as TrackRecord]);
          } else if (event === "dropped") {
            setDropped((prev) => [
              ...prev,
              {
                title: String(data.title || ""),
                score: Number(data.score || 0),
                reason: String(data.reason || ""),
              },
            ]);
          } else if (event === "usage") {
            onUsageUpdate?.(data as unknown as UsageSnapshot);
          } else if (event === "error") {
            setError(String(data.message || "Error"));
          }
        },
        controller.signal
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hunt failed");
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setHunting(false);
      onJobChange?.(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          <ScrambleText text={L.discoverTitle} />
        </h1>
        <button
          onClick={onOpenCreatePlaylist}
          onMouseEnter={() => setHoverBtn("create-top")}
          onMouseLeave={() => setHoverBtn((b) => (b === "create-top" ? null : b))}
          className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
        >
          <PlusSpringIcon
            hovered={hoverBtn === "create-top"}
            className="h-3.5 w-3.5 text-[var(--accent)]"
          />
          <ScrambleText text={L.newPlaylist} />
        </button>
      </div>

      {status && !ready && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D98A2B]/35 bg-[#D98A2B]/12 px-4 py-3 text-xs text-[#A86619] dark:text-[#E8A756]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {!toolsOk
                ? language === "vi"
                  ? "Thiếu công cụ yt-dlp hoặc ffmpeg. Vui lòng kiểm tra trong Cài đặt."
                  : "Missing yt-dlp or ffmpeg. Please check Settings."
                : language === "vi"
                ? "Bạn chưa gắn Gemini API Key. Hãy mở Cài đặt để kết nối trước khi tìm nhạc."
                : "API Key is missing. Open Settings to connect before discovering tracks."}
            </span>
          </div>
          {onOpenSettings && (
            <button
              onClick={onOpenSettings}
              className="btn-tactile rounded-lg border border-[#D98A2B]/40 bg-[var(--bg-surface)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)]"
            >
              {language === "vi" ? "Mở Cài đặt" : "Open Settings"}
            </button>
          )}
        </div>
      )}

      {status && ready && !hasCoreDna && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-4 py-3 text-xs text-[var(--text-primary)]">
          <div className="flex items-center gap-2">
            <SparkleTwinkleIcon className="h-4 w-4 shrink-0 text-[var(--accent)]" />
            <span>
              {activeJob?.kind === "onboarding"
                ? language === "vi"
                  ? "Đang tạo Hồ sơ gu gốc... Chức năng Tìm nhạc sẽ sẵn sàng ngay khi hoàn tất."
                  : "Building your Core Taste DNA... Discovery will unlock as soon as it finishes."
                : language === "vi"
                ? "Bạn cần tạo Hồ sơ gu gốc trước để AI hiểu gu nhạc và không tìm sai bài."
                : "Create your Core Taste DNA first so AI knows your taste before searching."}
            </span>
          </div>
          {onOpenOnboarding && (
            <button
              onClick={onOpenOnboarding}
              className="btn-tactile rounded-lg bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-[var(--accent-fg)]"
            >
              {language === "vi" ? "Tạo hồ sơ gu ngay" : "Setup Taste DNA"}
            </button>
          )}
        </div>
      )}

      {hasCoreDna && structuredProfile && (
        <TasteProbeCard
          language={language}
          profile={structuredProfile}
          compact
          onProfileUpdated={setStructuredProfile}
        />
      )}

      {otherJobRunning && hasCoreDna && (
        <div className="rounded-2xl border border-[#D98A2B]/35 bg-[#D98A2B]/10 px-4 py-2.5 text-xs text-[#A86619] dark:text-[#E8A756]">
          {language === "vi"
            ? "App đang chạy một tác vụ khác. Vui lòng đợi xong hoặc bấm Dừng ở cột bên trái."
            : "Another task is currently running. Please wait or click Stop in the sidebar."}
        </div>
      )}

      {playlists.length === 0 ? (
        <div
          data-tour="discover-hunt"
          className="animate-card-enter liquid-surface flex flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-16 text-center"
        >
          <div className="mb-4 flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-[#E05A47]" />
            <span className="h-3 w-3 rounded-full bg-[#D98A2B]" />
            <span className="h-3 w-3 rounded-full bg-[#4E8B6E]" />
            <span className="h-3 w-3 rounded-full bg-[#3B6FD4]" />
          </div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            <ScrambleText text={L.emptyPlaylistsTitle} />
          </h2>
          <p className="mt-1.5 max-w-sm text-sm text-[var(--text-secondary)]">
            <ScrambleText text={L.emptyPlaylistsDesc} />
          </p>
          <button
            onClick={onOpenCreatePlaylist}
            onMouseEnter={() => setHoverBtn("create-empty")}
            onMouseLeave={() => setHoverBtn((b) => (b === "create-empty" ? null : b))}
            className="btn-tactile mt-6 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
          >
            <PlusSpringIcon hovered={hoverBtn === "create-empty"} className="h-4 w-4" />
            <ScrambleText text={L.newPlaylist} />
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {playlists.map((p) => {
              const active = p.id === activePlaylistId;
              const swatch = getPlaylistSwatch(p.color);
              return (
                <button
                  key={p.id}
                  onClick={() => onSelectPlaylistId(p.id)}
                  className={`btn-tactile inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium ${
                    active
                      ? "text-[var(--text-primary)] shadow-xs"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  }`}
                  style={
                    active
                      ? {
                          borderColor: swatch.hex,
                          backgroundColor: swatch.softLight,
                        }
                      : undefined
                  }
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: swatch.hex }}
                  />
                  <span>{p.name}</span>
                  {p.isExplore && (
                    <span className="rounded-full bg-black/5 px-1.5 py-0.5 text-[10px] text-[var(--text-muted)] dark:bg-white/10">
                      <ScrambleText text={L.exploreBadge} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div
            data-tour="discover-hunt"
            className="liquid-surface flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 md:flex-row"
          >
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !hunting && void handleHunt()}
              placeholder={L.huntPromptPlaceholder}
              className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
            <button
              onClick={handleHunt}
              disabled={hunting || !canHunt}
              onMouseEnter={() => setHoverBtn("hunt")}
              onMouseLeave={() => setHoverBtn((b) => (b === "hunt" ? null : b))}
              className="btn-tactile inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-2.5 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {hunting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CompassNeedleIcon hovered={hoverBtn === "hunt"} className="h-4 w-4" />
              )}
              <ScrambleText text={hunting ? L.hunting : L.huntButton} />
            </button>
            {hunting && (
              <button
                onClick={handleStop}
                onMouseEnter={() => setHoverBtn("stop")}
                onMouseLeave={() => setHoverBtn((b) => (b === "stop" ? null : b))}
                className="btn-tactile inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#E05A47]/40 bg-[#E05A47]/12 px-4 py-2.5 text-sm font-semibold text-[#C44432] hover:bg-[#E05A47]/20 dark:text-[#F07D6C]"
              >
                <StopSquareIcon hovered={hoverBtn === "stop"} className="h-3.5 w-3.5" />
                {language === "vi" ? "Dừng" : "Stop"}
              </button>
            )}
          </div>
        </>
      )}

      {hunting && statusText && (
        <div className="animate-card-enter liquid-surface space-y-2 rounded-2xl border border-[var(--accent)]/25 bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-3.5 shrink-0 items-end gap-0.5">
                <span className="animate-eq-bar h-3 w-0.5 rounded-full bg-[var(--accent)]" />
                <span className="animate-eq-bar h-3 w-0.5 rounded-full bg-[var(--accent)] [animation-delay:180ms]" />
                <span className="animate-eq-bar h-3 w-0.5 rounded-full bg-[var(--accent)] [animation-delay:360ms]" />
              </div>
              <span className="truncate font-medium text-[var(--text-primary)]">{statusText}</span>
            </div>
            <span className="shrink-0 font-mono text-[11px] text-[var(--accent)]">
              {tracks.length}/5
            </span>
          </div>
          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-all duration-500 ease-out"
              style={{ width: `${Math.max(12, Math.min(100, (tracks.length / 5) * 100))}%` }}
            />
            <div className="animate-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
          </div>
          {tracks.length > 0 && (
            <div className="text-[11px] text-[#3B7358] dark:text-[#6EB593]">
              {language === "vi"
                ? `✨ Đã có ${tracks.length} bài khớp — bạn có thể bấm nghe ngay bên dưới trong lúc AI tải ngầm & lọc tiếp!`
                : `✨ ${tracks.length} match(es) ready — start listening below while AI prefetches & auditions more!`}
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-[#E05A47]/30 bg-[#E05A47]/10 px-4 py-3 text-xs text-[#C44432] dark:text-[#F07D6C]">
          {error}
        </div>
      )}

      {dropped.length > 0 && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="mb-2 flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <ShieldX className="h-4 w-4 text-[#D94848]" />
            <ScrambleText text={L.droppedHeader} /> ({dropped.length})
          </div>
          <div className="space-y-1">
            {dropped.map((d, i) => (
              <div key={i} className="text-xs text-[var(--text-muted)]">
                • <span className="text-[var(--text-primary)]">{d.title}</span> ({d.score}/10) —{" "}
                {d.reason}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-4">
        {tracks.map((track, i) => (
          <TrackCard
            key={track.videoId}
            index={i}
            track={track}
            language={language}
            playlists={playlists}
            defaultPlaylistId={activePlaylistId}
            onRated={(updated) =>
              setTracks((prev) => prev.map((tr) => (tr.videoId === updated.videoId ? updated : tr)))
            }
            onAddToPlaylist={onAddToPlaylist}
            onOpenCreatePlaylist={onOpenCreatePlaylist}
          />
        ))}
      </div>

      {previousTracks.length > 0 && (
        <div className="space-y-2.5 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {language === "vi"
                ? `Đã tìm thấy trước đó (${previousTracks.length})`
                : `Previously found (${previousTracks.length})`}
            </h2>
            <button
              type="button"
              onClick={() => setPreviousTracks([])}
              className="text-[11px] text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              {language === "vi" ? "Dọn danh sách" : "Clear list"}
            </button>
          </div>
          <div className="space-y-2">
            {previousTracks.map((track, i) => (
              <TrackCard
                key={`prev-${track.videoId}`}
                index={i}
                track={track}
                compactMode
                language={language}
                playlists={playlists}
                defaultPlaylistId={activePlaylistId}
                onRated={(updated) =>
                  setPreviousTracks((prev) =>
                    prev.map((tr) => (tr.videoId === updated.videoId ? updated : tr))
                  )
                }
                onAddToPlaylist={onAddToPlaylist}
                onOpenCreatePlaylist={onOpenCreatePlaylist}
              />
            ))}
          </div>
        </div>
      )}
      <ScrollToTracksButton trackCount={tracks.length} language={language} />
    </div>
  );
}
