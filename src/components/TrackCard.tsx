import { Check, ExternalLink, Pause, Play, ShieldAlert, Star, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import { usePlayer } from "../context/PlayerContext";
import { t } from "../i18n";
import type { Language, Playlist, TrackRecord } from "../types";
import { ChevronToggleIcon, PlusSpringIcon } from "./AnimatedIcons";
import { ScrambleText } from "./ScrambleText";

interface TrackCardProps {
  track: TrackRecord;
  language: Language;
  playlists: Playlist[];
  defaultPlaylistId?: string;
  compactMode?: boolean;
  index?: number;
  onRated: (updated: TrackRecord, insight: string, dnaUpdated: boolean) => void;
  onAddToPlaylist: (playlistId: string, track: TrackRecord) => Promise<void>;
  onOpenCreatePlaylist?: () => void;
}

export function TrackCard({
  track,
  language,
  playlists,
  defaultPlaylistId,
  compactMode = false,
  index = 0,
  onRated,
  onAddToPlaylist,
  onOpenCreatePlaylist,
}: TrackCardProps) {
  const L = t(language);
  const { currentTrack, isPlaying, playTrack } = usePlayer();
  const isCurrent = currentTrack?.videoId === track.videoId;

  const [expanded, setExpanded] = useState(!compactMode);
  const [hoverChevron, setHoverChevron] = useState(false);
  const [hoverAdd, setHoverAdd] = useState(false);

  useEffect(() => {
    setExpanded(!compactMode);
  }, [compactMode]);

  const [score, setScore] = useState<number>(
    track.userScore ?? Math.round(track.evaluation.predictedScore)
  );
  const [feedbackTags, setFeedbackTags] = useState<string[]>([]);
  const [note, setNote] = useState<string>(track.userNote ?? "");
  const [savingRate, setSavingRate] = useState(false);
  const [rateSavedMsg, setRateSavedMsg] = useState<string | null>(null);
  const [selectedPlaylist, setSelectedPlaylist] = useState<string>(
    defaultPlaylistId || playlists[0]?.id || ""
  );
  const [added, setAdded] = useState(false);

  useEffect(() => {
    if (defaultPlaylistId) {
      setSelectedPlaylist(defaultPlaylistId);
    } else if (!selectedPlaylist && playlists[0]?.id) {
      setSelectedPlaylist(playlists[0].id);
    }
  }, [defaultPlaylistId, playlists]);

  const scoreTone =
    track.evaluation.predictedScore >= 8
      ? "bg-[#4E8B6E]/12 text-[#3B7358] dark:text-[#6EB593] border-[#4E8B6E]/25"
      : track.evaluation.predictedScore >= 6.5
      ? "bg-[#D98A2B]/12 text-[#A86619] dark:text-[#E5A454] border-[#D98A2B]/25"
      : "bg-[#E05A47]/12 text-[#C44432] dark:text-[#F07D6C] border-[#E05A47]/25";

  const handleRate = async () => {
    setSavingRate(true);
    setRateSavedMsg(null);
    try {
      const res = await fetch("/api/rate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: track.videoId,
          userScore: score,
          userNote: note,
          tags: feedbackTags,
        }),
      });
      const data = (await res.json()) as {
        track: TrackRecord;
        learnedInsight: string;
        dnaUpdated: boolean;
      };
      onRated(data.track, data.learnedInsight, data.dnaUpdated);
      setRateSavedMsg(data.learnedInsight || L.savedToast);
    } finally {
      setSavingRate(false);
    }
  };

  const handleAdd = async () => {
    const targetId = selectedPlaylist || playlists[0]?.id;
    if (!targetId) {
      onOpenCreatePlaylist?.();
      return;
    }
    await onAddToPlaylist(targetId, track);
    void fetch("/api/signals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "save_playlist",
        videoId: track.videoId,
        title: track.title,
        channel: track.channel,
        predictedScore: track.evaluation?.predictedScore,
      }),
    }).catch(() => {});
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  };

  if (!expanded) {
    return (
      <div
        className="animate-card-enter liquid-surface flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 transition hover:border-[var(--border-strong)]"
        style={{ animationDelay: `${Math.min(index * 28, 220)}ms` }}
      >
        <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-[var(--bg-muted)] ring-1 ring-[var(--border-subtle)]">
          <img src={track.thumbnail} alt={track.title} className="h-full w-full object-cover" />
          <button
            onClick={() => playTrack(track)}
            className="absolute inset-0 flex items-center justify-center bg-black/35 text-white transition hover:bg-black/50"
            title={L.playTrack}
          >
            {isCurrent && isPlaying ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="ml-0.5 h-3.5 w-3.5" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="min-w-0 flex-1 text-left"
        >
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
              {track.title}
            </span>
            {track.evaluation.vetoTriggered && (
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#E05A47]" />
            )}
            {track.evaluation.instantHook && !track.evaluation.vetoTriggered && (
              <Zap className="h-3 w-3 shrink-0 text-[#3B6FD4] dark:text-[#7AA3F0]" />
            )}
          </div>
          <div className="truncate text-[11px] text-[var(--text-muted)]">
            {track.channel} · {track.durationText}
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${scoreTone}`}
          >
            {track.evaluation.predictedScore}/10
          </span>
          {typeof track.userScore === "number" && (
            <span className="inline-flex items-center gap-0.5 rounded-full border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--accent)]">
              <Star className="h-2.5 w-2.5 fill-current" />
              {track.userScore}
            </span>
          )}
          <button
            onClick={handleAdd}
            onMouseEnter={() => setHoverAdd(true)}
            onMouseLeave={() => setHoverAdd(false)}
            title={
              playlists.length === 0
                ? L.newPlaylist
                : added
                ? L.addedToPlaylist
                : L.addToPlaylist
            }
            className="btn-tactile inline-flex h-7 items-center gap-1 rounded-lg bg-[#4E8B6E]/14 px-2 text-[11px] font-medium text-[#3B7358] hover:bg-[#4E8B6E]/22 dark:text-[#6EB593]"
          >
            {added ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <PlusSpringIcon hovered={hoverAdd} className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {added ? L.addedToPlaylist : "Playlist"}
            </span>
          </button>
          <button
            onClick={() => setExpanded(true)}
            onMouseEnter={() => setHoverChevron(true)}
            onMouseLeave={() => setHoverChevron(false)}
            title={language === "vi" ? "Xem chi tiết" : "Expand details"}
            className="btn-tactile flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <ChevronToggleIcon hovered={hoverChevron} expanded={false} className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="animate-card-enter card-elevate liquid-surface rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 hover:border-[var(--border-strong)]"
      style={{ animationDelay: `${Math.min(index * 55, 330)}ms` }}
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-start">
        <div className="relative h-24 w-40 shrink-0 overflow-hidden rounded-xl bg-[var(--bg-muted)] ring-1 ring-[var(--border-subtle)]">
          <img src={track.thumbnail} alt={track.title} className="h-full w-full object-cover" />
          <button
            onClick={() => playTrack(track)}
            className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-90 transition hover:bg-black/45"
            title={L.playTrack}
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#181715] shadow-md">
              {isCurrent && isPlaying ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="ml-0.5 h-4 w-4" />
              )}
            </div>
          </button>
          <span className="absolute right-1.5 bottom-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
            {track.durationText}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate text-base font-semibold text-[var(--text-primary)]">
                {track.title}
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{track.channel}</p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {track.evaluation.instantHook && !track.evaluation.vetoTriggered && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#3B6FD4]/25 bg-[#3B6FD4]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#3B6FD4] dark:text-[#7AA3F0]">
                  <Zap className="h-3 w-3" />
                  <ScrambleText text={L.instantHook} />
                </span>
              )}
              {track.evaluation.vetoTriggered && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#E05A47]/25 bg-[#E05A47]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#E05A47]">
                  <ShieldAlert className="h-3 w-3" />
                  <ScrambleText text={L.vetoTriggered} />
                </span>
              )}
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${scoreTone}`}>
                <ScrambleText text={L.aiScore} />: {track.evaluation.predictedScore}/10
              </span>
              <button
                onClick={() => setExpanded(false)}
                onMouseEnter={() => setHoverChevron(true)}
                onMouseLeave={() => setHoverChevron(false)}
                title={language === "vi" ? "Thu gọn 1 dòng" : "Collapse to compact row"}
                className="btn-tactile flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <ChevronToggleIcon hovered={hoverChevron} expanded={true} className="h-4 w-4" />
              </button>
            </div>
          </div>

          <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
            {track.evaluation.summary}
          </p>

          {track.evaluation.vetoTriggered && track.evaluation.vetoReason && (
            <div className="mt-2 rounded-xl border border-[#E05A47]/25 bg-[#E05A47]/10 px-3 py-2 text-xs text-[#C44432] dark:text-[#F07D6C]">
              {track.evaluation.vetoReason}
            </div>
          )}

          <div className="mt-3 grid gap-2 text-xs md:grid-cols-3">
            <div className="rounded-xl bg-[var(--bg-muted)] p-2.5">
              <div className="font-medium text-[var(--text-muted)]">
                <ScrambleText text={L.melodyLyric} />
              </div>
              <div className="mt-0.5 text-[var(--text-primary)]">
                {track.evaluation.dnaBreakdown.melodyLyric}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--bg-muted)] p-2.5">
              <div className="font-medium text-[var(--text-muted)]">
                <ScrambleText text={L.beatFit} />
              </div>
              <div className="mt-0.5 text-[var(--text-primary)]">
                {track.evaluation.dnaBreakdown.beatFit}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--bg-muted)] p-2.5">
              <div className="font-medium text-[var(--text-muted)]">
                <ScrambleText text={L.vocalFlow} />
              </div>
              <div className="mt-0.5 text-[var(--text-primary)]">
                {track.evaluation.dnaBreakdown.vocalFlow}
              </div>
            </div>
          </div>
        </div>
      </div>

      {track.evaluation.segments?.length > 0 && (
        <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
          <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            <ScrambleText text={L.segmentsTitle} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {track.evaluation.segments.map((seg, i) => {
              const segStyle =
                seg.sentiment === "veto"
                  ? "border-[#E05A47]/30 bg-[#E05A47]/10 text-[#C44432] dark:text-[#F07D6C]"
                  : seg.sentiment === "positive"
                  ? "border-[#4E8B6E]/30 bg-[#4E8B6E]/10 text-[#3B7358] dark:text-[#6EB593]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-secondary)]";
              return (
                <button
                  key={i}
                  onClick={() => playTrack(track, seg.startSec)}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-left text-xs transition hover:opacity-85 ${segStyle}`}
                >
                  <span className="font-mono font-semibold">{seg.timestamp}</span>
                  <span className="opacity-50">·</span>
                  <span className="font-medium">{seg.label}:</span>
                  <span className="max-w-[240px] truncate opacity-85">{seg.note}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            <ScrambleText text={L.ratePrompt} />
          </span>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <button
                key={n}
                onClick={() => setScore(n)}
                className={`h-7 w-7 rounded-lg text-xs font-medium transition ${
                  score === n
                    ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                    : "bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={L.notePlaceholder}
            className="w-44 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2.5 py-1 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
          <button
            onClick={handleRate}
            disabled={savingRate}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] disabled:opacity-50"
          >
            {savingRate ? "..." : <ScrambleText text={L.submitRate} />}
          </button>
          <div className="flex flex-wrap gap-1 pt-1">
            {(language === "vi"
              ? ["Hook cuốn", "Beat sạch", "Đúng vibe", "Beat chói", "Vào chậm", "Sai mood"]
              : ["Instant hook", "Clean beat", "Great vibe", "Harsh beat", "Slow intro", "Off mood"]
            ).map((tag) => {
              const active = feedbackTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() =>
                    setFeedbackTags((prev) =>
                      prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]
                    )
                  }
                  className={`rounded-full border px-2 py-0.5 text-[10px] transition ${
                    active
                      ? "border-[var(--accent)] bg-[var(--accent)]/15 font-medium text-[var(--accent)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {playlists.length > 1 && (
            <select
              value={selectedPlaylist}
              onChange={(e) => setSelectedPlaylist(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none"
            >
              {playlists.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={handleAdd}
            onMouseEnter={() => setHoverAdd(true)}
            onMouseLeave={() => setHoverAdd(false)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#4E8B6E]/14 px-3 py-1.5 text-xs font-medium text-[#3B7358] transition hover:bg-[#4E8B6E]/22 dark:text-[#6EB593]"
          >
            {added ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <PlusSpringIcon hovered={hoverAdd} className="h-3.5 w-3.5" />
            )}
            <ScrambleText
              text={
                playlists.length === 0
                  ? L.newPlaylist
                  : added
                  ? L.addedToPlaylist
                  : L.addToPlaylist
              }
            />
          </button>
          <a
            href={track.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {L.openYoutube}
          </a>
        </div>
      </div>

      {rateSavedMsg && (
        <div className="mt-2.5 rounded-lg bg-[#4E8B6E]/10 px-3 py-1.5 text-xs text-[#3B7358] dark:text-[#6EB593]">
          {rateSavedMsg}
        </div>
      )}
    </div>
  );
}
