import { Pause, Play, Volume2 } from "lucide-react";
import { usePlayer } from "../context/PlayerContext";
import { t } from "../i18n";
import type { Language } from "../types";
import { ScrambleText } from "./ScrambleText";

function fmt(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function BottomPlayer({ language }: { language: Language }) {
  const { currentTrack, isPlaying, currentTime, duration, volume, togglePlay, seekTo, setVolume } =
    usePlayer();
  const L = t(language);

  const totalDur = duration || currentTrack?.durationSec || 1;
  const pct = Math.min(100, Math.max(0, (currentTime / totalDur) * 100));

  return (
    <footer
      data-tour="bottom-player"
      className="liquid-surface relative z-20 shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-3"
    >
      <div className="mx-auto flex max-w-6xl items-center gap-6">
        {currentTrack ? (
          <>
            <div className="flex w-60 shrink-0 items-center gap-3">
              <img
                src={currentTrack.thumbnail}
                alt={currentTrack.title}
                className="h-10 w-10 rounded-lg object-cover ring-1 ring-[var(--border-subtle)]"
              />
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                  {currentTrack.title}
                </div>
                <div className="truncate text-xs text-[var(--text-muted)]">
                  {currentTrack.channel}
                </div>
              </div>
            </div>

            <div className="flex flex-1 flex-col gap-1.5">
              <div className="flex items-center justify-center gap-4">
                <button
                  onClick={togglePlay}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--text-primary)] text-[var(--bg-surface)] transition hover:scale-105"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5" />}
                </button>
              </div>

              <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
                <span className="w-9 text-right tabular-nums">{fmt(currentTime)}</span>
                <div
                  className="relative h-1.5 flex-1 cursor-pointer rounded-full bg-[var(--bg-hover)]"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = (e.clientX - rect.left) / rect.width;
                    seekTo(ratio * totalDur);
                  }}
                >
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all"
                    style={{ width: `${pct}%` }}
                  />
                  {currentTrack.evaluation.segments?.map((seg, i) => {
                    const segPct = Math.min(98, Math.max(2, (seg.startSec / totalDur) * 100));
                    const dotColor =
                      seg.sentiment === "veto"
                        ? "bg-[#E05A47]"
                        : seg.sentiment === "positive"
                        ? "bg-[#4E8B6E]"
                        : "bg-[var(--text-muted)]";
                    return (
                      <span
                        key={i}
                        title={`${seg.timestamp} — ${seg.label}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          seekTo(seg.startSec);
                        }}
                        className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[var(--bg-surface)] ${dotColor}`}
                        style={{ left: `${segPct}%` }}
                      />
                    );
                  })}
                </div>
                <span className="w-9 tabular-nums">{fmt(totalDur)}</span>
              </div>
            </div>

            <div className="flex w-32 shrink-0 items-center gap-2">
              <Volume2 className="h-4 w-4 text-[var(--text-muted)]" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="h-1 w-full accent-[var(--accent)]"
              />
            </div>
          </>
        ) : (
          <div className="flex w-full items-center justify-center py-1.5 text-xs text-[var(--text-muted)]">
            <ScrambleText text={L.noTrackSelected} />
          </div>
        )}
      </div>
    </footer>
  );
}
