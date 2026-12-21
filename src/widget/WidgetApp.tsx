import {
  Disc3,
  Heart,
  Maximize2,
  Pause,
  Pin,
  PinOff,
  Play,
  Radar,
  SkipBack,
  SkipForward,
  ThumbsDown,
} from "lucide-react";
import { useEffect, useState } from "react";
import { getPlaylistSwatch } from "../lib/palette";
import type { DesktopAudioState, WidgetCommand } from "../types";

const INITIAL_STATE: DesktopAudioState = {
  currentTrack: null,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  bins: Array.from({ length: 16 }, () => 0),
  hasNext: false,
  hasPrev: false,
  hunting: false,
  huntStatus: "",
  playlists: [],
  activePlaylistId: "",
  language: "vi",
  theme: "light",
};

export function WidgetApp() {
  const [state, setState] = useState<DesktopAudioState>(INITIAL_STATE);
  const [hovered, setHovered] = useState(false);
  const [visible, setVisible] = useState(false);
  const [pinMode, setPinMode] = useState<"top" | "desktop">("top");

  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (!window.favSongsDesktop) return;
    const unsubAudio = window.favSongsDesktop.onAudioState((next) => {
      setState(next);
    });
    const unsubVis = window.favSongsDesktop.onWidgetVisibility?.((v) => {
      setVisible(v);
    });
    return () => {
      unsubAudio();
      unsubVis?.();
    };
  }, []);

  const send = (type: WidgetCommand["type"], payload?: WidgetCommand["payload"]) => {
    window.favSongsDesktop?.sendWidgetCommand({ type, payload });
  };

  const togglePin = () => {
    const next = pinMode === "top" ? "desktop" : "top";
    setPinMode(next);
    window.favSongsDesktop?.setWidgetPinMode(next);
  };

  const isVi = state.language === "vi";
  const isDarkTone = state.theme === "dark";
  const track = state.currentTrack;
  const activePlaylist = state.playlists.find((p) => p.id === state.activePlaylistId);
  const swatch = getPlaylistSwatch(activePlaylist?.color);

  const cardThemeClass = isDarkTone
    ? "border-[#2F2C28] bg-[#1B1917]/84 text-[#F5F2EC]"
    : "border-white/60 bg-white/82 text-[#181715]";

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative flex h-screen w-screen items-center justify-center bg-transparent p-3 select-none"
      style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
    >
      <div
        className={`pointer-events-none absolute inset-4 rounded-3xl blur-2xl transition-all duration-500 ${
          visible ? "opacity-35 scale-100" : "opacity-0 scale-75"
        }`}
        style={{ backgroundColor: state.isPlaying || state.hunting ? swatch.hex : "transparent" }}
      />

      <div
        className={`relative flex w-full flex-col overflow-hidden rounded-3xl border shadow-2xl backdrop-blur-2xl transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${cardThemeClass} ${
          hovered ? "p-3.5" : "p-3"
        } ${
          visible
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-7 scale-90 opacity-0"
        }`}
      >
        <div className="flex items-center gap-3.5">
          <div className="relative h-16 w-16 shrink-0">
            {state.hunting ? (
              <div
                className="relative flex h-full w-full items-center justify-center rounded-full border"
                style={{ borderColor: swatch.hex, backgroundColor: swatch.softLight }}
              >
                <div
                  className="animate-radar absolute inset-0 rounded-full"
                  style={{
                    background: `conic-gradient(from 0deg, ${swatch.hex}99 0deg, transparent 80deg, transparent 360deg)`,
                  }}
                />
                <div
                  className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full ${
                    isDarkTone ? "bg-[#1B1917]" : "bg-white"
                  }`}
                >
                  <Radar className="h-4 w-4" style={{ color: swatch.hex }} />
                </div>
              </div>
            ) : (
              <div
                className="animate-vinyl relative flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-stone-800 via-stone-950 to-black p-1 shadow-lg ring-1 ring-black/15"
                style={{
                  animationPlayState: state.isPlaying ? "running" : "paused",
                }}
              >
                <div className="absolute inset-1.5 rounded-full border border-white/10" />
                <div className="absolute inset-3 rounded-full border border-white/5" />
                {track ? (
                  <img
                    src={track.thumbnail}
                    alt={track.title}
                    className="h-8 w-8 rounded-full object-cover ring-1 ring-white/25"
                  />
                ) : (
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-full"
                    style={{ backgroundColor: swatch.softLight }}
                  >
                    <Disc3 className="h-4 w-4" style={{ color: swatch.hex }} />
                  </div>
                )}
                <div className="absolute h-2 w-2 rounded-full bg-[#F7F6F2] ring-1 ring-black/30" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="truncate text-xs font-semibold">
                {state.hunting
                  ? isVi
                    ? "Đang tìm nhạc..."
                    : "Searching..."
                  : track
                  ? track.title
                  : "FavSongsEngine"}
              </div>
              {track && !state.hunting && (
                <span
                  className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{ backgroundColor: swatch.softLight, color: swatch.hex }}
                >
                  {track.evaluation.predictedScore}
                </span>
              )}
            </div>

            <div
              className={`mt-0.5 truncate text-[11px] ${
                isDarkTone ? "text-[#C2BBB0]" : "text-[#5C5852]"
              }`}
            >
              {state.toast ? (
                <span style={{ color: swatch.hex }}>{state.toast}</span>
              ) : state.hunting ? (
                <span>{state.huntStatus}</span>
              ) : track ? (
                track.channel
              ) : activePlaylist ? (
                activePlaylist.name
              ) : isVi ? (
                "Sẵn sàng"
              ) : (
                "Ready"
              )}
            </div>

            <div className="mt-2 flex h-5 items-end gap-[3px]">
              {state.bins.map((val, idx) => {
                const h = Math.max(14, Math.round(val * 100));
                return (
                  <div
                    key={idx}
                    className="flex-1 rounded-full transition-all duration-75"
                    style={{
                      height: `${state.isPlaying ? h : 16}%`,
                      backgroundColor:
                        state.isPlaying || state.hunting
                          ? swatch.hex
                          : isDarkTone
                          ? "rgba(255,255,255,0.14)"
                          : "rgba(24,23,21,0.12)",
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>

        <div
          className={`overflow-hidden transition-all duration-300 ${
            hovered ? "mt-3 max-h-24 opacity-100" : "max-h-0 opacity-0"
          }`}
          style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
        >
          <div
            className={`flex items-center justify-between gap-2 border-t pt-2.5 ${
              isDarkTone ? "border-white/10" : "border-[#E6E1D7]"
            }`}
          >
            <div className="flex items-center gap-1">
              <button
                onClick={() => send("prev")}
                disabled={!state.hasPrev}
                className="rounded-lg p-1.5 opacity-75 transition hover:opacity-100 disabled:opacity-25"
                title="Prev"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => send("togglePlay")}
                disabled={!track}
                className={`flex h-7 w-7 items-center justify-center rounded-full transition hover:scale-105 disabled:opacity-40 ${
                  isDarkTone ? "bg-[#F5F2EC] text-[#141312]" : "bg-[#181715] text-white"
                }`}
                title="Play / Pause"
              >
                {state.isPlaying ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="ml-0.5 h-3.5 w-3.5" />
                )}
              </button>
              <button
                onClick={() => send("next")}
                disabled={!state.hasNext}
                className="rounded-lg p-1.5 opacity-75 transition hover:opacity-100 disabled:opacity-25"
                title="Next"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              {state.playlists.length > 0 && (
                <select
                  value={state.activePlaylistId}
                  onChange={(e) => send("selectPlaylist", { playlistId: e.target.value })}
                  className={`max-w-[92px] truncate rounded-lg border px-1.5 py-1 text-[10px] focus:outline-none ${
                    isDarkTone
                      ? "border-[#2F2C28] bg-[#211F1D] text-[#F5F2EC]"
                      : "border-[#E6E1D7] bg-[#F2EFE9] text-[#181715]"
                  }`}
                >
                  {state.playlists.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                onClick={() => send("quickHunt")}
                disabled={state.hunting}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                style={{ backgroundColor: swatch.hex }}
              >
                <Radar className={`h-3 w-3 ${state.hunting ? "animate-spin" : ""}`} />
                {isVi ? "Tìm" : "Find"}
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => send("quickRate", { score: 9 })}
                disabled={!track}
                className="rounded-lg bg-[#4E8B6E]/15 p-1.5 text-[#4E8B6E] transition hover:bg-[#4E8B6E]/25 disabled:opacity-30"
                title={isVi ? "Lưu" : "Save"}
              >
                <Heart className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => send("quickRate", { score: 3 })}
                disabled={!track}
                className="rounded-lg bg-[#E05A47]/15 p-1.5 text-[#E05A47] transition hover:bg-[#E05A47]/25 disabled:opacity-30"
                title={isVi ? "Bỏ qua" : "Skip"}
              >
                <ThumbsDown className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={togglePin}
                className="rounded-lg p-1.5 opacity-75 transition hover:opacity-100"
                style={pinMode === "top" ? { color: swatch.hex } : undefined}
              >
                {pinMode === "top" ? (
                  <Pin className="h-3.5 w-3.5" />
                ) : (
                  <PinOff className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                onClick={() => send("openMain")}
                className="rounded-lg p-1.5 opacity-75 transition hover:opacity-100"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
