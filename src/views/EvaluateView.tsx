import { AlertTriangle, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  EvaluateScanIcon,
  SearchLensIcon,
  SparkleTwinkleIcon,
  StopSquareIcon,
} from "../components/AnimatedIcons";
import { ScrambleText } from "../components/ScrambleText";
import { SegmentedControl } from "../components/SegmentedControl";
import { TrackCard } from "../components/TrackCard";
import { t } from "../i18n";
import { streamSsePost } from "../lib/sse";
import type { ActiveJobState, Language, Playlist, SystemStatus, TrackRecord, UsageSnapshot } from "../types";

interface EvaluateViewProps {
  language: Language;
  status?: SystemStatus | null;
  activeJob?: ActiveJobState | null;
  onJobChange?: (job: ActiveJobState | null) => void;
  activePlaylistId: string;
  playlists: Playlist[];
  onAddToPlaylist: (playlistId: string, track: TrackRecord) => Promise<void>;
  onOpenCreatePlaylist: () => void;
  onUsageUpdate?: (usage: UsageSnapshot) => void;
  onOpenSettings?: () => void;
  onOpenOnboarding?: () => void;
}

export function EvaluateView({
  language,
  status = null,
  activeJob = null,
  onJobChange,
  activePlaylistId,
  playlists,
  onAddToPlaylist,
  onOpenCreatePlaylist,
  onUsageUpdate,
  onOpenSettings,
  onOpenOnboarding,
}: EvaluateViewProps) {
  const L = t(language);
  const [urlsText, setUrlsText] = useState("");
  const [filterPlaylistId, setFilterPlaylistId] = useState<string>(activePlaylistId || "");
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [results, setResults] = useState<TrackRecord[]>([]);
  const [history, setHistory] = useState<TrackRecord[]>([]);
  const [error, setError] = useState("");
  const [hoverEval, setHoverEval] = useState(false);
  const [hoverStop, setHoverStop] = useState(false);
  const [hoverSearch, setHoverSearch] = useState(false);
  const [historyCompact, setHistoryCompact] = useState<"compact" | "full">("compact");
  const [historyFilter, setHistoryFilter] = useState<"all" | "high" | "rated" | "veto">("all");
  const [historySearch, setHistorySearch] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const toolsOk = Boolean(status?.ytDlp.available && status?.ffmpeg.available);
  const ready = Boolean(toolsOk && status?.apiConfigured);
  const otherJobRunning = Boolean(activeJob && activeJob.kind !== "evaluate");
  const urlCount = urlsText
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean).length;
  const overLimit = urlCount > 10;

  const handleStop = () => {
    abortRef.current?.abort();
    void fetch("/api/jobs/cancel", { method: "POST" });
  };

  const loadHistory = async () => {
    const res = await fetch("/api/history");
    setHistory((await res.json()) as TrackRecord[]);
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const handleEvaluate = async () => {
    if (!ready || otherJobRunning) return;
    setError("");
    const urls = urlsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    if (urls.length === 0) return;
    if (urls.length > 10) {
      setError(
        language === "vi"
          ? "Vui lòng chấm tối đa 10 link mỗi lần để tránh chạm giới hạn tốc độ API."
          : "Please evaluate at most 10 links per batch to avoid hitting API rate limits."
      );
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setResults([]);
    setLoading(true);
    setStatusText(L.evaluating);
    onJobChange?.({ kind: "evaluate", status: L.evaluating });

    try {
      await streamSsePost(
        "/api/evaluate",
        { urls, playlistId: filterPlaylistId || undefined },
        (event, data) => {
          if (event === "status") {
            const phase =
              data.phase === "downloading"
                ? language === "vi"
                  ? "Đang tải"
                  : "Downloading"
                : language === "vi"
                ? "Đang nghe"
                : "Listening";
            const nextText = `[${data.current}/${data.total}] ${phase}${data.title ? `: ${data.title}` : "..."}`;
            setStatusText(nextText);
            onJobChange?.({ kind: "evaluate", status: nextText });
          } else if (event === "track") {
            setResults((prev) => [...prev, data as unknown as TrackRecord]);
          } else if (event === "usage") {
            onUsageUpdate?.(data as unknown as UsageSnapshot);
          } else if (event === "error") {
            setError(String(data.message || "Error"));
          } else if (event === "done") {
            void loadHistory();
          }
        },
        controller.signal
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setLoading(false);
      onJobChange?.(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          <ScrambleText text={L.evaluateTitle} />
        </h1>

        {playlists.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[var(--text-muted)]">
              <ScrambleText text={L.evaluateFilterLabel} />
            </span>
            <select
              value={filterPlaylistId}
              onChange={(e) => setFilterPlaylistId(e.target.value)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] focus:outline-none"
            >
              <option value="">{L.evaluateBaseProfile}</option>
              {playlists.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}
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
                ? "Bạn chưa gắn Gemini API Key. Hãy mở Cài đặt để kết nối trước khi chấm điểm."
                : "API Key is missing. Open Settings to connect before evaluating tracks."}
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

      {status && ready && !status.hasCoreDna && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-2">
            <SparkleTwinkleIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
            <span>
              {language === "vi"
                ? "Mẹo: Bạn vẫn có thể chấm thử link ngay, nhưng tạo Hồ sơ gu gốc trước sẽ giúp AI chấm sát gu hơn nhiều."
                : "Tip: You can evaluate links now, though setting up your Core Taste DNA first makes scores much more accurate."}
            </span>
          </div>
          {onOpenOnboarding && (
            <button
              onClick={onOpenOnboarding}
              className="btn-tactile rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]"
            >
              {language === "vi" ? "Tạo gu gốc" : "Setup DNA"}
            </button>
          )}
        </div>
      )}

      {otherJobRunning && (
        <div className="rounded-2xl border border-[#D98A2B]/35 bg-[#D98A2B]/10 px-4 py-2.5 text-xs text-[#A86619] dark:text-[#E8A756]">
          {language === "vi"
            ? "App đang chạy một tác vụ khác. Vui lòng đợi xong hoặc bấm Dừng ở cột bên trái."
            : "Another task is currently running. Please wait or click Stop in the sidebar."}
        </div>
      )}

      <div
        data-tour="evaluate-box"
        className="liquid-surface space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
      >
        <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
          <span>
            {language === "vi"
              ? "Tối đa 10 link mỗi lần để tránh chạm giới hạn tốc độ API"
              : "Up to 10 links per batch to avoid API rate limits"}
          </span>
          <span className={`font-mono ${overLimit ? "font-semibold text-[#D94848]" : ""}`}>
            {urlCount}/10
          </span>
        </div>
        <textarea
          rows={4}
          value={urlsText}
          onChange={(e) => setUrlsText(e.target.value)}
          placeholder={L.evaluatePlaceholder}
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={handleEvaluate}
              disabled={loading || !ready || otherJobRunning || overLimit || urlCount === 0}
              onMouseEnter={() => setHoverEval(true)}
              onMouseLeave={() => setHoverEval(false)}
              className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <EvaluateScanIcon hovered={hoverEval} className="h-4 w-4" />
              )}
              <ScrambleText text={loading ? L.evaluating : L.evaluateBtn} />
            </button>
            {loading && (
              <button
                onClick={handleStop}
                onMouseEnter={() => setHoverStop(true)}
                onMouseLeave={() => setHoverStop(false)}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[#E05A47]/40 bg-[#E05A47]/12 px-4 py-2.5 text-sm font-semibold text-[#C44432] hover:bg-[#E05A47]/20 dark:text-[#F07D6C]"
              >
                <StopSquareIcon hovered={hoverStop} className="h-3.5 w-3.5" />
                {language === "vi" ? "Dừng" : "Stop"}
              </button>
            )}
          </div>
          {loading && statusText && (
            <span className="text-xs text-[var(--text-secondary)]">{statusText}</span>
          )}
        </div>

        {error && (
          <div className="rounded-xl bg-[#E05A47]/10 px-3 py-2 text-xs text-[#C44432] dark:text-[#F07D6C]">
            {error}
          </div>
        )}
      </div>

      {results.length > 0 && (
        <div className="space-y-4">
          {results.map((track, i) => (
            <TrackCard
              key={track.videoId}
              index={i}
              track={track}
              language={language}
              playlists={playlists}
              defaultPlaylistId={filterPlaylistId || playlists[0]?.id}
              onRated={(updated) => {
                setResults((prev) => prev.map((tr) => (tr.videoId === updated.videoId ? updated : tr)));
                setHistory((prev) => prev.map((tr) => (tr.videoId === updated.videoId ? updated : tr)));
              }}
              onAddToPlaylist={onAddToPlaylist}
              onOpenCreatePlaylist={onOpenCreatePlaylist}
            />
          ))}
        </div>
      )}

      {history.length > 0 && (() => {
        const q = historySearch.trim().toLowerCase();
        const filteredHistory = history.filter((tr) => {
          if (historyFilter === "high" && tr.evaluation.predictedScore < 8) return false;
          if (historyFilter === "rated" && typeof tr.userScore !== "number") return false;
          if (historyFilter === "veto" && !tr.evaluation.vetoTriggered) return false;
          if (q) {
            const hay = `${tr.title} ${tr.channel}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        return (
          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <ScrambleText text={L.recentHistory} /> ({filteredHistory.length}/{history.length})
              </h2>

              <SegmentedControl
                value={historyCompact}
                onChange={setHistoryCompact}
                options={[
                  { value: "compact", label: language === "vi" ? "Gọn" : "Compact" },
                  { value: "full", label: language === "vi" ? "Đầy đủ" : "Full" },
                ]}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                onMouseEnter={() => setHoverSearch(true)}
                onMouseLeave={() => setHoverSearch(false)}
                className="relative flex-1 min-w-[200px]"
              >
                <SearchLensIcon
                  hovered={hoverSearch}
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder={
                    language === "vi"
                      ? "Tìm nhanh trong lịch sử theo tên bài hoặc kênh..."
                      : "Search history by title or channel..."
                  }
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", vi: "Tất cả", en: "All" },
                    { id: "high", vi: "Điểm cao ≥8", en: "High ≥8" },
                    { id: "rated", vi: "Đã chấm", en: "Rated" },
                    { id: "veto", vi: "Bị loại", en: "Veto" },
                  ] as const
                ).map((pill) => {
                  const active = historyFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setHistoryFilter(pill.id)}
                      className={`btn-tactile rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                        active
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {language === "vi" ? pill.vi : pill.en}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredHistory.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-6 text-center text-xs text-[var(--text-muted)]">
                {language === "vi"
                  ? "Không có bài nào khớp bộ lọc hiện tại."
                  : "No tracks match the current filter."}
              </div>
            ) : (
              <div className={historyCompact === "compact" ? "space-y-2" : "space-y-4"}>
                {filteredHistory.slice(0, 30).map((track, i) => (
                  <TrackCard
                    key={`hist-${track.videoId}`}
                    index={i}
                    track={track}
                    compactMode={historyCompact === "compact"}
                    language={language}
                    playlists={playlists}
                    defaultPlaylistId={filterPlaylistId || playlists[0]?.id}
                    onRated={(updated) =>
                      setHistory((prev) =>
                        prev.map((tr) => (tr.videoId === updated.videoId ? updated : tr))
                      )
                    }
                    onAddToPlaylist={onAddToPlaylist}
                    onOpenCreatePlaylist={onOpenCreatePlaylist}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
