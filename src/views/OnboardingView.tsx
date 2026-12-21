import { FileText, Loader2, Sparkles, Youtube } from "lucide-react";
import { useState } from "react";
import { ScrambleText } from "../components/ScrambleText";
import { SegmentedControl } from "../components/SegmentedControl";
import { t } from "../i18n";
import { streamSsePost } from "../lib/sse";
import type { Language } from "../types";

interface OnboardingViewProps {
  language: Language;
  onComplete: () => void;
  onBusyChange?: (busy: boolean, status: string) => void;
}

export function OnboardingView({ language, onComplete, onBusyChange }: OnboardingViewProps) {
  const L = t(language);
  const [mode, setMode] = useState<"links" | "import">("links");
  const [likedText, setLikedText] = useState("");
  const [dislikedText, setDislikedText] = useState("");
  const [notes, setNotes] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");

  const handleBuildFromLinks = async () => {
    setError("");
    const likedUrls = likedText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const dislikedUrls = dislikedText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    if (likedUrls.length === 0) {
      setError(
        language === "vi"
          ? "Vui lòng dán ít nhất 1 link YouTube."
          : "Please paste at least 1 YouTube URL."
      );
      return;
    }

    setLoading(true);
    const startMsg = language === "vi" ? "Đang khởi tạo..." : "Starting...";
    setStatusMsg(startMsg);
    onBusyChange?.(true, startMsg);
    try {
      await streamSsePost(
        "/api/onboarding/build",
        { likedUrls, dislikedUrls, notes },
        (event, data) => {
          if (event === "status") {
            const msg = String(data.message || "");
            setStatusMsg(msg);
            onBusyChange?.(true, msg);
          } else if (event === "error") {
            setError(String(data.message || "Error"));
          } else if (event === "done") {
            onBusyChange?.(false, "");
            onComplete();
          }
        }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
      onBusyChange?.(false, "");
    }
  };

  const handleImportMarkdown = async () => {
    setError("");
    if (!markdown.trim()) {
      setError(language === "vi" ? "Nội dung đang trống." : "Markdown content is empty.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/onboarding/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: markdown }),
      });
      if (!res.ok) throw new Error("Import failed");
      onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
        <ScrambleText text={L.onboardingTitle} />
      </h1>

      <SegmentedControl
        fullWidth
        value={mode}
        onChange={setMode}
        options={[
          {
            value: "links",
            label: (
              <>
                <Youtube className="h-4 w-4 text-[var(--accent)]" />
                <ScrambleText text={L.tabQuickLinks} />
              </>
            ),
          },
          {
            value: "import",
            label: (
              <>
                <FileText className="h-4 w-4 text-[#3B6FD4]" />
                <ScrambleText text={L.tabImportMd} />
              </>
            ),
          },
        ]}
      />

      {mode === "links" ? (
        <div key="ob-links" className="animate-view-enter liquid-surface space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              <ScrambleText text={L.likedLinksLabel} />
            </label>
            <textarea
              rows={4}
              value={likedText}
              onChange={(e) => setLikedText(e.target.value)}
              placeholder="https://youtu.be/..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              <ScrambleText text={L.dislikedLinksLabel} />
            </label>
            <textarea
              rows={2}
              value={dislikedText}
              onChange={(e) => setDislikedText(e.target.value)}
              placeholder="https://youtu.be/..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              <ScrambleText text={L.extraNotesLabel} />
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={L.notePlaceholder}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          {statusMsg && (
            <div className="flex items-center gap-2 rounded-xl bg-[var(--bg-muted)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
              {statusMsg}
            </div>
          )}
          {error && (
            <div className="rounded-xl bg-[#E05A47]/10 px-4 py-2.5 text-xs text-[#C44432] dark:text-[#F07D6C]">
              {error}
            </div>
          )}

          <button
            onClick={handleBuildFromLinks}
            disabled={loading}
            className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            <ScrambleText text={L.buildDnaBtn} />
          </button>
        </div>
      ) : (
        <div key="ob-import" className="animate-view-enter liquid-surface space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              <ScrambleText text={L.pasteMdLabel} />
            </label>
            <textarea
              rows={12}
              value={markdown}
              onChange={(e) => setMarkdown(e.target.value)}
              placeholder="# Core Music Taste DNA..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-3.5 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-[#E05A47]/10 px-4 py-2.5 text-xs text-[#C44432] dark:text-[#F07D6C]">
              {error}
            </div>
          )}

          <button
            onClick={handleImportMarkdown}
            disabled={loading}
            className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            <FileText className="h-4 w-4" />
            <ScrambleText text={L.importDnaBtn} />
          </button>
        </div>
      )}
    </div>
  );
}
