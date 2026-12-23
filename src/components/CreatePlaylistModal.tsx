import { Compass, Loader2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { t } from "../i18n";
import { PLAYLIST_COLOR_LIST } from "../lib/palette";
import type { Language, Playlist, PlaylistColor } from "../types";
import { ScrambleText } from "./ScrambleText";

interface CreatePlaylistModalProps {
  open: boolean;
  language: Language;
  onClose: () => void;
  onCreated: (playlist: Playlist) => void;
}

export function CreatePlaylistModal({
  open,
  language,
  onClose,
  onCreated,
}: CreatePlaylistModalProps) {
  const L = t(language);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState<PlaylistColor>("coral");
  const [isExplore, setIsExplore] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          color,
          isExplore,
        }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          errData.error ||
            (language === "vi" ? "Không thể tạo playlist. Vui lòng thử lại." : "Could not create playlist.")
        );
      }
      const created = (await res.json()) as Playlist;
      setName("");
      setDescription("");
      setColor("coral");
      setIsExplore(false);
      onCreated(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="animate-backdrop-fade fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-sm"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="animate-modal-pop w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-6 shadow-2xl"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            <ScrambleText text={L.createPlaylistTitle} />
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              <ScrambleText text={L.playlistNameLabel} />
            </label>
            <input
              type="text"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={L.playlistNamePlaceholder}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              <ScrambleText text={L.playlistDescLabel} />
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={L.playlistDescPlaceholder}
              className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
              <ScrambleText text={L.playlistColorLabel} />
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              {PLAYLIST_COLOR_LIST.map((swatch) => {
                const selected = color === swatch.id;
                return (
                  <button
                    key={swatch.id}
                    type="button"
                    onClick={() => setColor(swatch.id)}
                    title={language === "vi" ? swatch.labelVi : swatch.labelEn}
                    className={`h-7 w-7 rounded-full transition ${
                      selected
                        ? "scale-110 ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-surface)]"
                        : "opacity-80 hover:scale-105 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsExplore((v) => !v)}
            className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
              isExplore
                ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-muted)]"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Compass
                className={`h-4 w-4 ${
                  isExplore ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                }`}
              />
              <div>
                <div className="text-xs font-medium text-[var(--text-primary)]">
                  <ScrambleText text={L.exploreModeLabel} />
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  <ScrambleText text={L.exploreModeHint} />
                </div>
              </div>
            </div>
            <span
              className={`h-4 w-7 rounded-full p-0.5 transition ${
                isExplore ? "bg-[var(--accent)]" : "bg-[var(--border-strong)]"
              }`}
            >
              <span
                className={`block h-3 w-3 rounded-full bg-white transition-transform ${
                  isExplore ? "translate-x-3" : "translate-x-0"
                }`}
              />
            </span>
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-[#D94848]/35 bg-[#D94848]/10 px-3 py-2 text-xs text-[#D94848]">
            {error}
          </div>
        )}

        {submitting && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3 py-2 text-xs font-medium text-[var(--accent)]">
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            <span>
              {language === "vi"
                ? "Đang tạo playlist mới, vui lòng đợi một chút..."
                : "Creating your new playlist, please wait..."}
            </span>
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] disabled:opacity-40"
          >
            <ScrambleText text={L.cancelBtn} />
          </button>
          <button
            type="submit"
            disabled={!name.trim() || submitting}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>
              {submitting
                ? language === "vi"
                  ? "Đang tạo..."
                  : "Creating..."
                : <ScrambleText text={L.createBtn} />}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
