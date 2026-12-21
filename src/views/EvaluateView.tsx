import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { EvaluateScanIcon } from "../components/AnimatedIcons";
import { ScrambleText } from "../components/ScrambleText";
import { TrackCard } from "../components/TrackCard";
import { t } from "../i18n";
import { streamSsePost } from "../lib/sse";
import type { Language, Playlist, TrackRecord } from "../types";

interface EvaluateViewProps {
  language: Language;
  activePlaylistId: string;
  playlists: Playlist[];
  onAddToPlaylist: (playlistId: string, track: TrackRecord) => Promise<void>;
  onOpenCreatePlaylist: () => void;
}

export function EvaluateView({
  language,
  activePlaylistId,
  playlists,
  onAddToPlaylist,
  onOpenCreatePlaylist,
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

  const loadHistory = async () => {
    const res = await fetch("/api/history");
    setHistory((await res.json()) as TrackRecord[]);
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const handleEvaluate = async () => {
    setError("");
    const urls = urlsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    if (urls.length === 0) return;

    setResults([]);
    setLoading(true);
    setStatusText(L.evaluating);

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
            setStatusText(
              `[${data.current}/${data.total}] ${phase}${data.title ? `: ${data.title}` : "..."}`
            );
          } else if (event === "track") {
            setResults((prev) => [...prev, data as unknown as TrackRecord]);
          } else if (event === "error") {
            setError(String(data.message || "Error"));
          } else if (event === "done") {
            void loadHistory();
          }
        }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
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

      <div className="liquid-surface space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <textarea
          rows={4}
          value={urlsText}
          onChange={(e) => setUrlsText(e.target.value)}
          placeholder={L.evaluatePlaceholder}
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={handleEvaluate}
            disabled={loading}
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

      {history.length > 0 && (
        <div className="space-y-4 pt-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <ScrambleText text={L.recentHistory} /> ({history.length})
          </h2>
          {history.slice(0, 15).map((track, i) => (
            <TrackCard
              key={`hist-${track.videoId}`}
              index={i}
              track={track}
              language={language}
              playlists={playlists}
              defaultPlaylistId={filterPlaylistId || playlists[0]?.id}
              onRated={(updated) =>
                setHistory((prev) => prev.map((tr) => (tr.videoId === updated.videoId ? updated : tr)))
              }
              onAddToPlaylist={onAddToPlaylist}
              onOpenCreatePlaylist={onOpenCreatePlaylist}
            />
          ))}
        </div>
      )}
    </div>
  );
}
