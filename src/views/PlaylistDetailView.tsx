import {
  AlertTriangle,
  Check,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Play,
  Save,
  ShieldX,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  CompassNeedleIcon,
  RefreshSpinIcon,
  SparkleTwinkleIcon,
  StopSquareIcon,
} from "../components/AnimatedIcons";
import { ScrambleText } from "../components/ScrambleText";
import { ScrollToTracksButton } from "../components/ScrollToTracksButton";
import { SegmentedControl } from "../components/SegmentedControl";
import { TrackCard } from "../components/TrackCard";
import { usePlayer } from "../context/PlayerContext";
import { t } from "../i18n";
import { getPlaylistSwatch, PLAYLIST_COLOR_LIST } from "../lib/palette";
import { streamSsePost } from "../lib/sse";
import type {
  ActiveJobState,
  Language,
  Playlist,
  PlaylistColor,
  SystemStatus,
  TrackRecord,
  UsageSnapshot,
} from "../types";

export interface PlaylistHuntState {
  hunting: boolean;
  statusText: string;
  tracks: TrackRecord[];
  previousTracks?: TrackRecord[];
  dropped: Array<{ title: string; score: number; reason: string }>;
  error: string;
}

interface PlaylistDetailViewProps {
  language: Language;
  status?: SystemStatus | null;
  activeJob?: ActiveJobState | null;
  onJobChange?: (job: ActiveJobState | null) => void;
  playlist: Playlist;
  allPlaylists: Playlist[];
  activeSubTab?: "tracks" | "hunt" | "profile";
  onChangeSubTab?: (tab: "tracks" | "hunt" | "profile") => void;
  huntState?: PlaylistHuntState;
  onStartHunt?: (prompt: string) => void;
  onStopHunt?: () => void;
  onUpdateHuntTrack?: (track: TrackRecord) => void;
  onClearPreviousHuntTracks?: () => void;
  onRefresh: () => Promise<void>;
  onAddToPlaylist: (playlistId: string, track: TrackRecord) => Promise<void>;
  onUsageUpdate?: (usage: UsageSnapshot) => void;
  onOpenSettings?: () => void;
  onOpenOnboarding?: () => void;
  onDeleted: () => void;
}

export function PlaylistDetailView({
  language,
  status = null,
  activeJob = null,
  onJobChange,
  playlist,
  allPlaylists,
  activeSubTab,
  onChangeSubTab,
  huntState,
  onStartHunt,
  onStopHunt,
  onUpdateHuntTrack,
  onClearPreviousHuntTracks,
  onRefresh,
  onAddToPlaylist,
  onUsageUpdate,
  onOpenSettings,
  onOpenOnboarding,
  onDeleted,
}: PlaylistDetailViewProps) {
  const L = t(language);
  const { playTrack } = usePlayer();
  const swatch = getPlaylistSwatch(playlist.color);

  const [localTab, setLocalTab] = useState<"tracks" | "hunt" | "profile">("tracks");
  const tab = activeSubTab ?? localTab;
  const setTab = (next: "tracks" | "hunt" | "profile") => {
    setLocalTab(next);
    onChangeSubTab?.(next);
  };
  const [copied, setCopied] = useState(false);

  // Hunt tab state (lifted to App.tsx so switching tabs never loses running hunt)
  const [prompt, setPrompt] = useState("");
  const hunting = Boolean(huntState?.hunting);
  const statusText = huntState?.statusText || "";
  const huntTracks = huntState?.tracks || [];
  const previousHuntTracks = huntState?.previousTracks || [];
  const dropped = huntState?.dropped || [];
  const huntError = huntState?.error || "";

  // Profile edit state
  const [editName, setEditName] = useState(playlist.name);
  const [editDesc, setEditDesc] = useState(playlist.description);
  const [editColor, setEditColor] = useState<PlaylistColor>(playlist.color);
  const [editExplore, setEditExplore] = useState(playlist.isExplore);
  const [editProfile, setEditProfile] = useState(playlist.profileContent);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [hoverHunt, setHoverHunt] = useState(false);
  const [hoverStopHunt, setHoverStopHunt] = useState(false);

  // Per-playlist AI DNA builder & sync state
  const [dnaRefText, setDnaRefText] = useState("");
  const [dnaPrompt, setDnaPrompt] = useState("");
  const [dnaUseTracks, setDnaUseTracks] = useState(true);
  const [buildingDna, setBuildingDna] = useState(false);
  const [dnaStatus, setDnaStatus] = useState("");
  const [dnaError, setDnaError] = useState("");
  const [syncingCore, setSyncingCore] = useState(false);
  const [syncToast, setSyncToast] = useState("");
  const [hoverAiDna, setHoverAiDna] = useState(false);
  const [hoverSyncCore, setHoverSyncCore] = useState(false);
  const dnaAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setEditName(playlist.name);
    setEditDesc(playlist.description);
    setEditColor(playlist.color);
    setEditExplore(playlist.isExplore);
    setEditProfile(playlist.profileContent);
    setConfirmDelete(false);
    setDnaError("");
    setSyncToast("");
  }, [playlist.id, playlist.profileContent]);

  const handleRemoveTrack = async (videoId: string) => {
    await fetch(`/api/playlists/${playlist.id}/tracks/${videoId}`, { method: "DELETE" });
    await onRefresh();
  };

  const handleCopyLinks = async () => {
    await navigator.clipboard.writeText(playlist.tracks.map((tr) => tr.url).join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const toolsOk = Boolean(status?.ytDlp.available && status?.ffmpeg.available);
  const ready = Boolean(toolsOk && status?.apiConfigured);
  const hasCoreDna = Boolean(status?.hasCoreDna);
  const isThisPlaylistHunting =
    activeJob?.kind === "hunt" && activeJob.playlistId === playlist.id;
  const otherJobRunning = Boolean(activeJob && !isThisPlaylistHunting);
  const canHunt = ready && hasCoreDna && !otherJobRunning && !hunting;

  const dnaRefUrls = dnaRefText
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const dnaOverLimit = dnaRefUrls.length > 5;
  const otherJobBlockingDna = Boolean(
    activeJob && !(activeJob.kind === "playlist_dna" && activeJob.playlistId === playlist.id)
  );

  const handleStopHunt = () => {
    onStopHunt?.();
  };

  const handleHunt = () => {
    if (!canHunt) return;
    onStartHunt?.(prompt);
  };

  const handleStopBuildDna = () => {
    dnaAbortRef.current?.abort();
    void fetch("/api/jobs/cancel", { method: "POST" });
  };

  const handleBuildPlaylistDna = async () => {
    if (!ready || otherJobBlockingDna || dnaOverLimit) return;
    setDnaError("");
    setSyncToast("");
    dnaAbortRef.current?.abort();
    const controller = new AbortController();
    dnaAbortRef.current = controller;

    const startMsg =
      language === "vi" ? "Đang tạo ADN riêng cho Playlist..." : "Building Playlist DNA...";
    setBuildingDna(true);
    setDnaStatus(startMsg);
    onJobChange?.({
      kind: "playlist_dna",
      status: startMsg,
      playlistId: playlist.id,
      playlistName: playlist.name,
    });

    try {
      await streamSsePost(
        `/api/playlists/${playlist.id}/build-dna`,
        {
          referenceUrls: dnaRefUrls,
          userPrompt: dnaPrompt,
          includeExistingTracks: dnaUseTracks,
        },
        (event, data) => {
          if (event === "status") {
            const msg = String(data.message || "");
            setDnaStatus(msg);
            onJobChange?.({
              kind: "playlist_dna",
              status: msg,
              playlistId: playlist.id,
              playlistName: playlist.name,
            });
          } else if (event === "usage") {
            onUsageUpdate?.(data as unknown as UsageSnapshot);
          } else if (event === "error") {
            setDnaError(String(data.message || "Error"));
          } else if (event === "done") {
            const nextProfile = String(data.profileContent || "");
            if (nextProfile) {
              setEditProfile(nextProfile);
            }
            setDnaRefText("");
            setDnaPrompt("");
            void onRefresh();
          }
        },
        controller.signal
      );
    } catch (err) {
      setDnaError(err instanceof Error ? err.message : "Failed to build playlist DNA");
    } finally {
      if (dnaAbortRef.current === controller) {
        dnaAbortRef.current = null;
      }
      setBuildingDna(false);
      setDnaStatus("");
      onJobChange?.(null);
    }
  };

  const handleSyncToCoreDna = async () => {
    if (!ready || syncingCore || !editProfile.trim()) return;
    setSyncingCore(true);
    setDnaError("");
    setSyncToast("");
    try {
      // Save any local profile edits first before syncing
      await fetch(`/api/playlists/${playlist.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profileContent: editProfile }),
      });
      const res = await fetch(`/api/playlists/${playlist.id}/sync-core-dna`, {
        method: "POST",
      });
      const data = (await res.json()) as { summary?: string; error?: string; usage?: UsageSnapshot };
      if (!res.ok) {
        setDnaError(data.error || "Sync failed");
        return;
      }
      if (data.usage) {
        onUsageUpdate?.(data.usage);
      }
      setSyncToast(
        data.summary ||
          (language === "vi" ? "Đã đồng bộ gu này vào ADN gốc!" : "Synced into Core DNA!")
      );
      await onRefresh();
    } catch (err) {
      setDnaError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncingCore(false);
    }
  };

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      await fetch(`/api/playlists/${playlist.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim() || playlist.name,
          description: editDesc.trim(),
          color: editColor,
          isExplore: editExplore,
          profileContent: editProfile,
        }),
      });
      await onRefresh();
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2000);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDeletePlaylist = async () => {
    await fetch(`/api/playlists/${playlist.id}`, { method: "DELETE" });
    onDeleted();
  };

  const youtubePlaylistUrl =
    playlist.tracks.length > 0
      ? `https://www.youtube.com/watch_videos?video_ids=${playlist.tracks
          .slice(0, 50)
          .map((tr) => tr.videoId)
          .join(",")}`
      : null;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div
            className="mt-1 h-9 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: swatch.hex }}
          />
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                {playlist.name}
              </h1>
              {playlist.isExplore && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                  style={{ backgroundColor: swatch.softLight, color: swatch.hex }}
                >
                  <Compass className="h-3 w-3" />
                  <ScrambleText text={L.exploreBadge} />
                </span>
              )}
              <span className="text-xs text-[var(--text-muted)]">
                {playlist.tracks.length} <ScrambleText text={L.tracksCount} />
              </span>
            </div>
            {playlist.description && (
              <p className="mt-1 text-sm text-[var(--text-secondary)]">{playlist.description}</p>
            )}
          </div>
        </div>
      </div>

      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { value: "tracks", label: <ScrambleText text={L.tabTracks} /> },
          { value: "hunt", label: <ScrambleText text={L.tabHunt} /> },
          { value: "profile", label: <ScrambleText text={L.tabTaste} /> },
        ]}
      />

      {tab === "tracks" && (
        <div key="tab-tracks" className="animate-view-enter liquid-surface rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-4">
            <div className="flex flex-wrap items-center gap-2">
              {youtubePlaylistUrl && (
                <a
                  href={youtubePlaylistUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <ScrambleText text={L.exportYoutubeBtn} />
                </a>
              )}
              <button
                onClick={handleCopyLinks}
                disabled={playlist.tracks.length === 0}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[#4E8B6E]/30 bg-[#4E8B6E]/12 px-3 py-2 text-xs font-medium text-[#3B7358] hover:bg-[#4E8B6E]/20 disabled:opacity-40 dark:text-[#6EB593]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <ScrambleText text={copied ? L.copiedToast : L.copyLinksBtn} />
              </button>
              <a
                href={`/api/playlists/${playlist.id}/export/m3u`}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[#3B6FD4]/30 bg-[#3B6FD4]/12 px-3 py-2 text-xs font-medium text-[#2E5CB8] hover:bg-[#3B6FD4]/20 dark:text-[#7AA3F0]"
              >
                <Download className="h-3.5 w-3.5" />
                <ScrambleText text={L.exportM3uBtn} />
              </a>
            </div>
          </div>

          {playlist.tracks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <p className="text-sm text-[var(--text-muted)]">
                <ScrambleText text={L.emptyPlaylist} />
              </p>
              <button
                onClick={() => setTab("hunt")}
                onMouseEnter={() => setHoverHunt(true)}
                onMouseLeave={() => setHoverHunt(false)}
                className="btn-tactile mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
              >
                <CompassNeedleIcon hovered={hoverHunt} className="h-3.5 w-3.5" />
                <ScrambleText text={L.goHuntBtn} />
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {playlist.tracks.map((track) => (
                <div key={track.videoId} className="flex items-center gap-4 py-3">
                  <button
                    onClick={() => playTrack(track, 0, playlist.tracks)}
                    className="relative h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-[var(--bg-muted)]"
                  >
                    <img src={track.thumbnail} alt={track.title} className="h-full w-full object-cover" />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition hover:opacity-100">
                      <Play className="h-4 w-4 text-white" />
                    </span>
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                      {track.title}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {track.channel} · {track.durationText} · {track.evaluation.predictedScore}/10
                    </div>
                  </div>
                  <button
                    onClick={() => handleRemoveTrack(track.videoId)}
                    className="rounded-lg p-2 text-[var(--text-muted)] transition hover:bg-[#E05A47]/10 hover:text-[#E05A47]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "hunt" && (
        <div key="tab-hunt" className="animate-view-enter space-y-5">
          {status && !ready && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D98A2B]/35 bg-[#D98A2B]/12 px-4 py-3 text-xs text-[#A86619] dark:text-[#E8A756]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {!toolsOk
                    ? language === "vi"
                      ? "Thiếu yt-dlp hoặc ffmpeg. Vui lòng kiểm tra trong Cài đặt."
                      : "Missing yt-dlp or ffmpeg. Please check Settings."
                    : language === "vi"
                    ? "Bạn chưa gắn Gemini API Key. Hãy mở Cài đặt trước khi tìm nhạc."
                    : "API Key is missing. Open Settings before discovering tracks."}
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
                  {language === "vi"
                    ? "Cần tạo xong Hồ sơ gu gốc trước khi dùng Tìm thêm."
                    : "Please complete your Core Taste DNA before searching for tracks."}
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

          {otherJobRunning && hasCoreDna && (
            <div className="rounded-2xl border border-[#D98A2B]/35 bg-[#D98A2B]/10 px-4 py-2.5 text-xs text-[#A86619] dark:text-[#E8A756]">
              {language === "vi"
                ? "App đang chạy một tác vụ khác. Vui lòng đợi xong hoặc bấm Dừng ở cột bên trái."
                : "Another task is currently running. Please wait or click Stop in the sidebar."}
            </div>
          )}

          <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 backdrop-blur-md md:flex-row">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !hunting && canHunt && void handleHunt()}
              placeholder={L.huntPromptPlaceholder}
              className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
            <button
              onClick={handleHunt}
              disabled={hunting || !canHunt}
              onMouseEnter={() => setHoverHunt(true)}
              onMouseLeave={() => setHoverHunt(false)}
              className="btn-tactile inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-2.5 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {hunting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CompassNeedleIcon hovered={hoverHunt} className="h-4 w-4" />
              )}
              <ScrambleText text={hunting ? L.hunting : L.huntButton} />
            </button>
            {hunting && (
              <button
                onClick={handleStopHunt}
                onMouseEnter={() => setHoverStopHunt(true)}
                onMouseLeave={() => setHoverStopHunt(false)}
                className="btn-tactile inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#E05A47]/40 bg-[#E05A47]/12 px-4 py-2.5 text-sm font-semibold text-[#C44432] hover:bg-[#E05A47]/20 dark:text-[#F07D6C]"
              >
                <StopSquareIcon hovered={hoverStopHunt} className="h-3.5 w-3.5" />
                {language === "vi" ? "Dừng" : "Stop"}
              </button>
            )}
          </div>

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
                  {huntTracks.length}/5
                </span>
              </div>
              <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all duration-500 ease-out"
                  style={{ width: `${Math.max(12, Math.min(100, (huntTracks.length / 5) * 100))}%` }}
                />
                <div className="animate-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
              </div>
              {huntTracks.length > 0 && (
                <div className="text-[11px] text-[#3B7358] dark:text-[#6EB593]">
                  {language === "vi"
                    ? `✨ Đã có ${huntTracks.length} bài khớp — bạn có thể bấm nghe ngay bên dưới trong lúc AI tải ngầm & lọc tiếp!`
                    : `✨ ${huntTracks.length} match(es) ready — start listening below while AI prefetches & auditions more!`}
                </div>
              )}
            </div>
          )}

          {huntError && (
            <div className="rounded-2xl border border-[#E05A47]/30 bg-[#E05A47]/10 px-4 py-3 text-xs text-[#C44432] dark:text-[#F07D6C]">
              {huntError}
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
            {huntTracks.map((track, i) => (
              <TrackCard
                key={track.videoId}
                index={i}
                track={track}
                language={language}
                playlists={allPlaylists}
                defaultPlaylistId={playlist.id}
                onRated={(updated) => onUpdateHuntTrack?.(updated)}
                onAddToPlaylist={onAddToPlaylist}
              />
            ))}
          </div>

          {previousHuntTracks.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {language === "vi"
                    ? `Đã tìm thấy trước đó (${previousHuntTracks.length})`
                    : `Previously found (${previousHuntTracks.length})`}
                </h3>
                {onClearPreviousHuntTracks && (
                  <button
                    type="button"
                    onClick={onClearPreviousHuntTracks}
                    className="text-[11px] text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                  >
                    {language === "vi" ? "Dọn danh sách" : "Clear list"}
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {previousHuntTracks.map((track, i) => (
                  <TrackCard
                    key={`prev-pl-${track.videoId}`}
                    index={i}
                    track={track}
                    compactMode
                    language={language}
                    playlists={allPlaylists}
                    defaultPlaylistId={playlist.id}
                    onRated={(updated) => onUpdateHuntTrack?.(updated)}
                    onAddToPlaylist={onAddToPlaylist}
                  />
                ))}
              </div>
            </div>
          )}
          <ScrollToTracksButton trackCount={huntTracks.length} language={language} />
        </div>
      )}

      {tab === "profile" && (
        <div key="tab-profile" className="animate-view-enter liquid-surface space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                <ScrambleText text={L.playlistNameLabel} />
              </label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3.5 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                <ScrambleText text={L.playlistColorLabel} />
              </label>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {PLAYLIST_COLOR_LIST.map((sw) => (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={() => setEditColor(sw.id)}
                    className={`h-6 w-6 rounded-full transition ${
                      editColor === sw.id
                        ? "scale-110 ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-surface)]"
                        : "opacity-80 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              <ScrambleText text={L.playlistDescLabel} />
            </label>
            <input
              type="text"
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3.5 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setEditExplore((v) => !v)}
            className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
              editExplore
                ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-muted)]"
            }`}
          >
            <div>
              <div className="text-xs font-medium text-[var(--text-primary)]">
                <ScrambleText text={L.exploreModeLabel} />
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                <ScrambleText text={L.exploreModeHint} />
              </div>
            </div>
            <span
              className={`h-4 w-7 rounded-full p-0.5 transition ${
                editExplore ? "bg-[var(--accent)]" : "bg-[var(--border-strong)]"
              }`}
            >
              <span
                className={`block h-3 w-3 rounded-full bg-white transition-transform ${
                  editExplore ? "translate-x-3" : "translate-x-0"
                }`}
              />
            </span>
          </button>

          <div className="space-y-3 rounded-2xl border border-[var(--accent)]/25 bg-[var(--accent-soft)]/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <SparkleTwinkleIcon hovered={hoverAiDna} className="h-4 w-4 text-[var(--accent)]" />
                <span>
                  {language === "vi"
                    ? "Tạo / Chỉnh sửa ADN riêng cho Playlist bằng AI"
                    : "Create / Refine Playlist DNA with AI"}
                </span>
              </div>
              <span className="text-[11px] text-[var(--text-muted)]">
                {language === "vi"
                  ? "Ưu tiên ADN này khi tìm nhạc trong Playlist"
                  : "Used as primary taste when hunting in this playlist"}
              </span>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                <span>
                  {language === "vi"
                    ? "Link YouTube mẫu đặc trưng của playlist (không bắt buộc, tối đa 5 bài)"
                    : "Optional reference YouTube links for this playlist (max 5)"}
                </span>
                <span className={`font-mono ${dnaOverLimit ? "font-semibold text-[#D94848]" : "text-[var(--text-muted)]"}`}>
                  {dnaRefUrls.length}/5
                </span>
              </div>
              <textarea
                rows={2}
                value={dnaRefText}
                onChange={(e) => setDnaRefText(e.target.value)}
                placeholder="https://youtu.be/..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <input
              type="text"
              value={dnaPrompt}
              onChange={(e) => setDnaPrompt(e.target.value)}
              placeholder={
                language === "vi"
                  ? "Mô tả gu hoặc yêu cầu chỉnh sửa (vd: Nhạc ballad buồn ít beat mạnh, ưu tiên giọng nữ mượt...)"
                  : "Describe the vibe or edit request (e.g. Soft late-night indie, minimal drums, warm female vocals...)"
              }
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />

            {playlist.tracks.length > 0 && (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={dnaUseTracks}
                  onChange={(e) => setDnaUseTracks(e.target.checked)}
                  className="rounded accent-[var(--accent)]"
                />
                <span>
                  {language === "vi"
                    ? `Học thêm từ ${playlist.tracks.length} bài đã có trong Playlist này`
                    : `Also learn from ${playlist.tracks.length} existing track(s) in this playlist`}
                </span>
              </label>
            )}

            {buildingDna && dnaStatus && (
              <div className="flex items-center gap-2 rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
                <span>{dnaStatus}</span>
              </div>
            )}

            {dnaError && (
              <div className="rounded-xl bg-[#E05A47]/12 px-3 py-2 text-xs text-[#C44432] dark:text-[#F07D6C]">
                {dnaError}
              </div>
            )}

            {syncToast && (
              <div className="rounded-xl bg-[#4E8B6E]/15 px-3 py-2 text-xs text-[#3B7358] dark:text-[#6EB593]">
                {syncToast}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleBuildPlaylistDna()}
                disabled={buildingDna || !ready || otherJobBlockingDna || dnaOverLimit}
                onMouseEnter={() => setHoverAiDna(true)}
                onMouseLeave={() => setHoverAiDna(false)}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                {buildingDna ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <SparkleTwinkleIcon hovered={hoverAiDna} className="h-3.5 w-3.5" />
                )}
                {language === "vi" ? "Tạo / Cập nhật ADN bằng AI" : "Build / Refine DNA with AI"}
              </button>

              {buildingDna && (
                <button
                  type="button"
                  onClick={handleStopBuildDna}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[#E05A47]/40 bg-[#E05A47]/12 px-3 py-2 text-xs font-semibold text-[#C44432] hover:bg-[#E05A47]/20 dark:text-[#F07D6C]"
                >
                  <StopSquareIcon className="h-3 w-3" />
                  {language === "vi" ? "Dừng" : "Stop"}
                </button>
              )}

              {editProfile.trim() && (
                <button
                  type="button"
                  onClick={() => void handleSyncToCoreDna()}
                  disabled={syncingCore || buildingDna || !ready || activeJob?.kind === "onboarding"}
                  onMouseEnter={() => setHoverSyncCore(true)}
                  onMouseLeave={() => setHoverSyncCore(false)}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-50"
                >
                  {syncingCore ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshSpinIcon hovered={hoverSyncCore} className="h-3.5 w-3.5 text-[#4E8B6E]" />
                  )}
                  {language === "vi" ? "Đồng bộ vào ADN gốc" : "Sync to Core DNA"}
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              <ScrambleText text={L.playlistProfileLabel} />
            </label>
            <textarea
              rows={8}
              value={editProfile}
              onChange={(e) => setEditProfile(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-3.5 font-mono text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {confirmDelete ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleDeletePlaylist}
                  className="btn-tactile rounded-xl bg-[#D94848] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C23B3B]"
                >
                  <ScrambleText text={L.confirmDeleteBtn} />
                </button>
                <button
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-xl px-3 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  <ScrambleText text={L.cancelBtn} />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmDelete(true)}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[#D94848]/35 bg-[#D94848]/10 px-3.5 py-2 text-xs font-medium text-[#C53838] hover:bg-[#D94848]/18 dark:text-[#F07878]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <ScrambleText text={L.deletePlaylistBtn} />
              </button>
            )}

            <button
              onClick={handleSaveProfile}
              disabled={savingProfile}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {savedToast ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
              <ScrambleText text={savedToast ? L.savedToast : L.saveFileBtn} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
