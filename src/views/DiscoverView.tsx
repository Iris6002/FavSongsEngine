import { Loader2, ShieldX } from "lucide-react";
import { useState } from "react";
import { CompassNeedleIcon, PlusSpringIcon } from "../components/AnimatedIcons";
import { ScrambleText } from "../components/ScrambleText";
import { TrackCard } from "../components/TrackCard";
import { t } from "../i18n";
import { getPlaylistSwatch } from "../lib/palette";
import { streamSsePost } from "../lib/sse";
import type { Language, Playlist, TrackRecord } from "../types";

interface DiscoverViewProps {
  language: Language;
  playlists: Playlist[];
  activePlaylistId: string;
  onSelectPlaylistId: (id: string) => void;
  onOpenCreatePlaylist: () => void;
  onAddToPlaylist: (playlistId: string, track: TrackRecord) => Promise<void>;
}

export function DiscoverView({
  language,
  playlists,
  activePlaylistId,
  onSelectPlaylistId,
  onOpenCreatePlaylist,
  onAddToPlaylist,
}: DiscoverViewProps) {
  const L = t(language);
  const [prompt, setPrompt] = useState("");
  const [hunting, setHunting] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [tracks, setTracks] = useState<TrackRecord[]>([]);
  const [dropped, setDropped] = useState<Array<{ title: string; score: number; reason: string }>>([]);
  const [error, setError] = useState("");
  const [hoverBtn, setHoverBtn] = useState<"create-top" | "create-empty" | "hunt" | null>(null);

  const handleHunt = async () => {
    if (!activePlaylistId) return;
    setError("");
    setTracks([]);
    setDropped([]);
    setHunting(true);
    setStatusText(L.hunting);

    try {
      await streamSsePost(
        "/api/hunt",
        { playlistId: activePlaylistId, prompt, targetCount: 5 },
        (event, data) => {
          if (event === "status") {
            const phase = String(data.phase || "");
            if (phase === "auditioning") {
              setStatusText(
                `${data.index}/${data.poolSize} · ${data.acceptedCount}/${data.targetCount} · ${data.title}`
              );
            } else {
              setStatusText(String(data.message || ""));
            }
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
          } else if (event === "error") {
            setError(String(data.message || "Error"));
          }
        }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hunt failed");
    } finally {
      setHunting(false);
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

      {playlists.length === 0 ? (
        <div className="animate-card-enter liquid-surface flex flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-16 text-center">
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

          <div className="liquid-surface flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 md:flex-row">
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
              disabled={hunting || !activePlaylistId}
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
          </div>
        </>
      )}

      {hunting && statusText && (
        <div className="animate-card-enter flex items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--text-secondary)] backdrop-blur-md">
          <div className="flex h-3.5 items-end gap-0.5">
            <span className="animate-eq-bar h-3 w-0.5 rounded-full bg-[var(--accent)]" />
            <span className="animate-eq-bar h-3 w-0.5 rounded-full bg-[var(--accent)] [animation-delay:180ms]" />
            <span className="animate-eq-bar h-3 w-0.5 rounded-full bg-[var(--accent)] [animation-delay:360ms]" />
          </div>
          <span className="truncate">{statusText}</span>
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
    </div>
  );
}
