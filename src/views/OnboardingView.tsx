import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Loader2,
  ShieldAlert,
  X,
  Youtube,
} from "lucide-react";
import { useRef, useState } from "react";
import {
  BrandWaveIcon,
  PlusSpringIcon,
  ProfileDocIcon,
  SparkleTwinkleIcon,
  StopSquareIcon,
} from "../components/AnimatedIcons";
import { ScrambleText } from "../components/ScrambleText";
import { SegmentedControl } from "../components/SegmentedControl";
import { t } from "../i18n";
import { streamSsePost } from "../lib/sse";
import type { ActiveJobState, Language, SystemStatus, UsageSnapshot } from "../types";

interface OnboardingTrackRow {
  id: string;
  url: string;
  tags: string[];
  note: string;
}

const LIKED_CHIPS: Array<{ id: string; vi: string; en: string }> = [
  { id: "melody", vi: "Giai điệu cuốn", en: "Catchy melody" },
  { id: "hook", vi: "Hook ngay đầu", en: "Instant hook" },
  { id: "beat", vi: "Beat sạch / mượt", en: "Clean beat" },
  { id: "vocal", vi: "Giọng êm / hợp beat", en: "Smooth vocals" },
  { id: "vibe", vi: "Vibe chill / sâu", en: "Chill / deep vibe" },
  { id: "drop", vi: "Drop bùng nổ", en: "Hype drop" },
];

const DISLIKED_CHIPS: Array<{ id: string; vi: string; en: string }> = [
  { id: "noisy", vi: "Beat ồn / chói", en: "Harsh / noisy beat" },
  { id: "rap", vi: "Rap gắt / phá mood", en: "Harsh rap" },
  { id: "slow", vi: "Mở đầu chậm / chán", en: "Slow intro" },
  { id: "cheesy", vi: "Sến / lỗi thời", en: "Cheesy / dated" },
  { id: "vocal_off", vi: "Giọng lạc quẻ", en: "Mismatched vocals" },
];

const GLOBAL_VETO_CHIPS: Array<{ id: string; vi: string; en: string }> = [
  { id: "vinahouse", vi: "Beat ồn / Vinahouse / House Lak", en: "Noisy Vinahouse / generic club beat" },
  { id: "shouty_rap", vi: "Rap gắt / la hét phá mood", en: "Shouty / harsh rap breaking mood" },
  { id: "slow_intro", vi: "Intro dài / vào bài chậm chán", en: "Long / slow boring intro" },
  { id: "cheesy_old", vi: "Giai điệu sến / cũ kỹ", en: "Cheesy / outdated melody" },
  { id: "autotune", vi: "Quá nhiều Auto-tune giả", en: "Heavy artificial Auto-tune" },
  { id: "too_sad", vi: "Quá buồn / lê thê", en: "Too slow / overly sad" },
  { id: "too_harsh", vi: "Âm thanh chói tai / gắt", en: "Harsh / fatiguing mix" },
];

let rowSeq = 1;
function makeRow(url = ""): OnboardingTrackRow {
  return { id: `row-${rowSeq++}`, url, tags: [], note: "" };
}

interface OnboardingViewProps {
  language: Language;
  status?: SystemStatus | null;
  activeJob?: ActiveJobState | null;
  onJobChange?: (job: ActiveJobState | null) => void;
  onUsageUpdate?: (usage: UsageSnapshot) => void;
  onOpenSettings?: () => void;
  onRevealStart?: () => void;
  onFinishReveal?: (target: "discover" | "profile") => void;
  onComplete: () => void;
}

export function OnboardingView({
  language,
  status = null,
  activeJob = null,
  onJobChange,
  onUsageUpdate,
  onOpenSettings,
  onRevealStart,
  onFinishReveal,
  onComplete,
}: OnboardingViewProps) {
  const L = t(language);
  const [mode, setMode] = useState<"links" | "import">("links");
  const [stage, setStage] = useState<"form" | "sucking" | "vortex" | "reveal">("form");
  const [revealedDna, setRevealedDna] = useState("");
  const [likedRows, setLikedRows] = useState<OnboardingTrackRow[]>([makeRow(), makeRow()]);
  const [dislikedRows, setDislikedRows] = useState<OnboardingTrackRow[]>([makeRow()]);
  const [globalVetos, setGlobalVetos] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");
  const [showEmptyContextNudge, setShowEmptyContextNudge] = useState(false);
  const [hoverBuild, setHoverBuild] = useState(false);
  const [hoverStop, setHoverStop] = useState(false);
  const [hoverAddLiked, setHoverAddLiked] = useState(false);
  const [hoverAddDisliked, setHoverAddDisliked] = useState(false);
  const [hoverEditProfile, setHoverEditProfile] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const toolsOk = Boolean(status?.ytDlp.available && status?.ffmpeg.available);
  const ready = Boolean(toolsOk && status?.apiConfigured);
  const otherJobRunning = Boolean(activeJob && activeJob.kind !== "onboarding");

  const validLikedRows = likedRows.filter((r) => r.url.trim().length > 0);
  const validDislikedRows = dislikedRows.filter((r) => r.url.trim().length > 0);

  const hasAnyUserContext =
    validLikedRows.some((r) => r.tags.length > 0 || r.note.trim().length > 0) ||
    validDislikedRows.some((r) => r.tags.length > 0 || r.note.trim().length > 0) ||
    globalVetos.length > 0 ||
    notes.trim().length > 0;

  const updateRow = (
    setter: React.Dispatch<React.SetStateAction<OnboardingTrackRow[]>>,
    id: string,
    patch: Partial<OnboardingTrackRow>
  ) => {
    setter((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setShowEmptyContextNudge(false);
  };

  const toggleRowTag = (
    setter: React.Dispatch<React.SetStateAction<OnboardingTrackRow[]>>,
    id: string,
    tagLabel: string
  ) => {
    setter((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const exists = r.tags.includes(tagLabel);
        return {
          ...r,
          tags: exists ? r.tags.filter((tItem) => tItem !== tagLabel) : [...r.tags, tagLabel],
        };
      })
    );
    setShowEmptyContextNudge(false);
  };

  const handleMultiPaste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    rows: OnboardingTrackRow[],
    setter: React.Dispatch<React.SetStateAction<OnboardingTrackRow[]>>,
    rowId: string,
    maxRows: number
  ) => {
    const text = e.clipboardData.getData("text");
    const lines = text
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (lines.length <= 1) return;
    e.preventDefault();
    const next = [...rows];
    const idx = next.findIndex((r) => r.id === rowId);
    if (idx < 0) return;
    next[idx] = { ...next[idx], url: lines[0] };
    for (let i = 1; i < lines.length && next.length < maxRows; i++) {
      const emptyIdx = next.findIndex((r, pos) => pos > idx && !r.url.trim());
      if (emptyIdx >= 0) {
        next[emptyIdx] = { ...next[emptyIdx], url: lines[i] };
      } else {
        next.push(makeRow(lines[i]));
      }
    }
    setter(next.slice(0, maxRows));
  };

  const toggleGlobalVeto = (label: string) => {
    setGlobalVetos((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
    setShowEmptyContextNudge(false);
  };

  const handleStop = () => {
    abortRef.current?.abort();
    void fetch("/api/jobs/cancel", { method: "POST" });
    setStage("form");
  };

  const handleBuildFromLinks = async (bypassNudge = false) => {
    if (!ready || otherJobRunning) return;
    setError("");

    if (validLikedRows.length === 0) {
      setError(
        language === "vi"
          ? "Vui lòng dán ít nhất 1 link YouTube bài bạn thích."
          : "Please paste at least 1 liked YouTube URL."
      );
      return;
    }

    if (!bypassNudge && !hasAnyUserContext) {
      setShowEmptyContextNudge(true);
      return;
    }
    setShowEmptyContextNudge(false);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setStage("sucking");
    const startMsg =
      language === "vi"
        ? "Đang gom các bài mẫu và khởi tạo xoáy âm thanh..."
        : "Gathering your reference tracks...";
    setStatusMsg(startMsg);
    onJobChange?.({ kind: "onboarding", status: startMsg });

    await new Promise((r) => setTimeout(r, 490));
    if (controller.signal.aborted) {
      setLoading(false);
      setStage("form");
      onJobChange?.(null);
      return;
    }
    setStage("vortex");

    let finishedWithReveal = false;
    try {
      await streamSsePost(
        "/api/onboarding/build",
        {
          likedItems: validLikedRows.map((r) => ({
            url: r.url.trim(),
            tags: r.tags,
            note: r.note.trim(),
          })),
          dislikedItems: validDislikedRows.map((r) => ({
            url: r.url.trim(),
            tags: r.tags,
            note: r.note.trim(),
          })),
          globalVetos,
          notes,
        },
        (event, data) => {
          if (event === "status") {
            const msg = String(data.message || "");
            setStatusMsg(msg);
            onJobChange?.({ kind: "onboarding", status: msg });
          } else if (event === "usage") {
            onUsageUpdate?.(data as unknown as UsageSnapshot);
          } else if (event === "error") {
            setError(String(data.message || "Error"));
          } else if (event === "done") {
            finishedWithReveal = true;
            setRevealedDna(String(data.content || ""));
            setStage("reveal");
            onJobChange?.(null);
            if (onRevealStart) {
              onRevealStart();
            } else {
              onComplete();
            }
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
      if (!finishedWithReveal) {
        setStage("form");
      }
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

      {stage === "form" && (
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
      )}

      {mode === "links" && stage === "vortex" ? (
        <div
          key="ob-vortex"
          className="animate-vortex-enter liquid-surface flex flex-col items-center justify-center rounded-3xl border border-[var(--accent)]/30 bg-[var(--bg-surface)] px-8 py-14 text-center"
        >
          <div className="relative flex h-44 w-44 items-center justify-center">
            <div
              className="animate-vortex-pulse absolute inset-0 rounded-full"
              style={{
                background:
                  "radial-gradient(circle, var(--accent-soft) 0%, transparent 70%)",
              }}
            />
            <div className="animate-vortex-spin absolute inset-1 rounded-full border-2 border-dashed border-[var(--accent)]/45" />
            <div className="animate-vortex-spin-rev absolute inset-4 rounded-full border-2 border-t-[var(--accent)] border-r-[var(--accent)]/30 border-b-transparent border-l-transparent" />
            <div className="animate-vortex-spin-fast absolute inset-8 rounded-full border border-dashed border-[#4E8B6E]/60" />
            <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)] shadow-xl ring-4 ring-[var(--accent)]/20">
              <BrandWaveIcon active className="h-8 w-8" />
            </div>
          </div>

          <h2 className="mt-6 text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            {language === "vi"
              ? "Đang dệt Hồ sơ gu âm nhạc của bạn..."
              : "Weaving your Music Taste DNA..."}
          </h2>

          <p className="mt-2 max-w-md text-xs text-[var(--text-secondary)]">
            {statusMsg ||
              (language === "vi"
                ? "AI đang nghe trực tiếp từng bài mẫu và tổng hợp điểm thích/ghét của bạn."
                : "AI is listening to your reference tracks and synthesizing your taste profile.")}
          </p>

          <div className="relative mt-5 h-1.5 w-64 overflow-hidden rounded-full bg-[var(--bg-muted)]">
            <div className="h-full w-full rounded-full bg-[var(--accent)]/30" />
            <div className="animate-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/2 rounded-full bg-[var(--accent)]" />
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
            <span className="rounded-full border border-[#4E8B6E]/30 bg-[#4E8B6E]/12 px-2.5 py-0.5 font-medium text-[#3B7358] dark:text-[#6EB593]">
              {validLikedRows.length} {language === "vi" ? "bài thích" : "liked"}
            </span>
            {validDislikedRows.length > 0 && (
              <span className="rounded-full border border-[#E05A47]/30 bg-[#E05A47]/12 px-2.5 py-0.5 font-medium text-[#C44432] dark:text-[#F07D6C]">
                {validDislikedRows.length} {language === "vi" ? "bài ghét" : "disliked"}
              </span>
            )}
            {globalVetos.length > 0 && (
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2.5 py-0.5 text-[var(--text-secondary)]">
                {globalVetos.length} {language === "vi" ? "luật Veto" : "veto rules"}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleStop}
            onMouseEnter={() => setHoverStop(true)}
            onMouseLeave={() => setHoverStop(false)}
            className="btn-tactile mt-7 inline-flex items-center gap-1.5 rounded-xl border border-[#E05A47]/40 bg-[#E05A47]/12 px-4 py-2 text-xs font-semibold text-[#C44432] hover:bg-[#E05A47]/20 dark:text-[#F07D6C]"
          >
            <StopSquareIcon hovered={hoverStop} className="h-3 w-3" />
            {language === "vi" ? "Dừng & quay lại chỉnh sửa" : "Stop & edit inputs"}
          </button>
        </div>
      ) : mode === "links" && stage === "reveal" ? (
        <div
          key="ob-reveal"
          className="animate-dna-reveal liquid-surface space-y-5 rounded-3xl border border-[#4E8B6E]/35 bg-[var(--bg-surface)] p-6 shadow-lg"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#4E8B6E]/15 text-[#3B7358] dark:text-[#6EB593]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  {language === "vi"
                    ? "Hồ sơ gu âm nhạc của bạn đã sẵn sàng!"
                    : "Your Music Taste DNA is ready!"}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {language === "vi"
                    ? "AI đã tổng hợp xong gu cốt lõi & cổng phủ quyết từ các bài mẫu của bạn."
                    : "AI has synthesized your core taste & veto rules from your reference tracks."}
                </p>
              </div>
            </div>
          </div>

          <div className="max-h-[380px] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/75 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-[var(--text-primary)]">
            {revealedDna}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setStage("form");
                if (onFinishReveal) {
                  onFinishReveal("profile");
                } else {
                  onComplete();
                }
              }}
              onMouseEnter={() => setHoverEditProfile(true)}
              onMouseLeave={() => setHoverEditProfile(false)}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <ProfileDocIcon hovered={hoverEditProfile} className="h-3.5 w-3.5" />
              {language === "vi" ? "Mở mục Hồ sơ để chỉnh sửa thêm" : "Open Profile to refine"}
            </button>

            <button
              type="button"
              onClick={() => {
                setStage("form");
                if (onFinishReveal) {
                  onFinishReveal("discover");
                } else {
                  onComplete();
                }
              }}
              className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
            >
              {language === "vi" ? "Bắt đầu khám phá nhạc" : "Start discovering music"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : mode === "links" ? (
        <div
          key="ob-links"
          className={`liquid-surface space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 ${
            stage === "sucking" ? "animate-vortex-suck-in pointer-events-none" : "animate-view-enter"
          }`}
        >
          {status && !ready && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D98A2B]/35 bg-[#D98A2B]/12 px-4 py-2.5 text-xs text-[#A86619] dark:text-[#E8A756]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {!toolsOk
                    ? language === "vi"
                      ? "Thiếu công cụ yt-dlp hoặc ffmpeg. Vui lòng kiểm tra trong Cài đặt."
                      : "Missing yt-dlp or ffmpeg. Please check Settings."
                    : language === "vi"
                    ? "Bạn chưa gắn Gemini API Key. Gắn key trong Cài đặt để bắt đầu tạo gu."
                    : "API Key is not set yet. Add your key in Settings to build your taste profile."}
                </span>
              </div>
              {onOpenSettings && (
                <button
                  onClick={onOpenSettings}
                  className="btn-tactile rounded-lg border border-[#D98A2B]/40 bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)]"
                >
                  {language === "vi" ? "Mở Cài đặt" : "Open Settings"}
                </button>
              )}
            </div>
          )}

          {otherJobRunning && (
            <div className="rounded-xl border border-[#D98A2B]/35 bg-[#D98A2B]/10 px-4 py-2.5 text-xs text-[#A86619] dark:text-[#E8A756]">
              {language === "vi"
                ? "App đang chạy một tác vụ khác. Vui lòng đợi xong hoặc bấm Dừng ở cột bên trái trước khi tạo gu."
                : "Another task is currently running. Please wait or click Stop in the sidebar first."}
            </div>
          )}

          {/* Liked tracks */}
          <div data-tour="onboarding-liked" className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  <ScrambleText text={L.likedLinksLabel} />
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {language === "vi"
                    ? "Dán link rồi chọn nhanh 1–2 lý do bạn thích (hoặc dán nhiều link cùng lúc để tự tách dòng)"
                    : "Paste a link and tap 1–2 quick reasons why you love it (multi-line paste splits automatically)"}
                </div>
              </div>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                {validLikedRows.length}/5
              </span>
            </div>

            <div className="space-y-2.5">
              {likedRows.map((row, idx) => (
                <div
                  key={row.id}
                  className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/70 p-3"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#4E8B6E]/15 font-mono text-[11px] font-semibold text-[#3B7358] dark:text-[#6EB593]">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={row.url}
                      onChange={(e) => updateRow(setLikedRows, row.id, { url: e.target.value })}
                      onPaste={(e) => handleMultiPaste(e, likedRows, setLikedRows, row.id, 5)}
                      placeholder="https://youtu.be/..."
                      className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                    {likedRows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLikedRows((prev) => prev.filter((r) => r.id !== row.id))}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5 pl-7">
                    {LIKED_CHIPS.map((chip) => {
                      const label = language === "vi" ? chip.vi : chip.en;
                      const selected = row.tags.includes(label);
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => toggleRowTag(setLikedRows, row.id, label)}
                          className={`btn-tactile rounded-full border px-2.5 py-0.5 text-[11px] transition ${
                            selected
                              ? "border-[#4E8B6E] bg-[#4E8B6E]/15 font-medium text-[#3B7358] dark:text-[#6EB593]"
                              : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="pl-7">
                    <input
                      type="text"
                      value={row.note}
                      onChange={(e) => updateRow(setLikedRows, row.id, { note: e.target.value })}
                      placeholder={
                        language === "vi"
                          ? "Cảm nhận ngắn (tùy chọn, vd: thích đoạn điệp khúc 0:45, giọng hát rất êm...)"
                          : "Short feeling (optional, e.g. love the chorus at 0:45, warm vocal tone...)"
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>

            {likedRows.length < 5 && (
              <button
                type="button"
                onClick={() => setLikedRows((prev) => [...prev, makeRow()])}
                onMouseEnter={() => setHoverAddLiked(true)}
                onMouseLeave={() => setHoverAddLiked(false)}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-dashed border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
              >
                <PlusSpringIcon hovered={hoverAddLiked} className="h-3.5 w-3.5 text-[var(--accent)]" />
                {language === "vi" ? "Thêm bài thích" : "Add liked track"}
              </button>
            )}
          </div>

          {/* Disliked tracks */}
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  <ScrambleText text={L.dislikedLinksLabel} />
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {language === "vi"
                    ? "Không bắt buộc — giúp AI biết chính xác kiểu nhạc làm bạn muốn bấm tua"
                    : "Optional — teaches AI the exact sounds that make you skip"}
                </div>
              </div>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                {validDislikedRows.length}/3
              </span>
            </div>

            <div className="space-y-2.5">
              {dislikedRows.map((row, idx) => (
                <div
                  key={row.id}
                  className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/70 p-3"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#E05A47]/15 font-mono text-[11px] font-semibold text-[#C44432] dark:text-[#F07D6C]">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={row.url}
                      onChange={(e) => updateRow(setDislikedRows, row.id, { url: e.target.value })}
                      onPaste={(e) => handleMultiPaste(e, dislikedRows, setDislikedRows, row.id, 3)}
                      placeholder="https://youtu.be/..."
                      className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                    {dislikedRows.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDislikedRows((prev) => prev.filter((r) => r.id !== row.id))
                        }
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5 pl-7">
                    {DISLIKED_CHIPS.map((chip) => {
                      const label = language === "vi" ? chip.vi : chip.en;
                      const selected = row.tags.includes(label);
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => toggleRowTag(setDislikedRows, row.id, label)}
                          className={`btn-tactile rounded-full border px-2.5 py-0.5 text-[11px] transition ${
                            selected
                              ? "border-[#E05A47] bg-[#E05A47]/15 font-medium text-[#C44432] dark:text-[#F07D6C]"
                              : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="pl-7">
                    <input
                      type="text"
                      value={row.note}
                      onChange={(e) => updateRow(setDislikedRows, row.id, { note: e.target.value })}
                      placeholder={
                        language === "vi"
                          ? "Đoạn nào làm bạn thấy khó chịu? (tùy chọn)"
                          : "What part turned you off? (optional)"
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>

            {dislikedRows.length < 3 && (
              <button
                type="button"
                onClick={() => setDislikedRows((prev) => [...prev, makeRow()])}
                onMouseEnter={() => setHoverAddDisliked(true)}
                onMouseLeave={() => setHoverAddDisliked(false)}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-dashed border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
              >
                <PlusSpringIcon hovered={hoverAddDisliked} className="h-3.5 w-3.5 text-[#E05A47]" />
                {language === "vi" ? "Thêm bài ghét" : "Add disliked track"}
              </button>
            )}
          </div>

          {/* Global 1-tap Veto chips */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <ShieldAlert className="h-3.5 w-3.5 text-[#E05A47]" />
              <span>
                {language === "vi"
                  ? "Lỗi hay làm bạn tua bài (chọn nhanh 1 chạm, không bắt buộc)"
                  : "Instant-skip dealbreakers (1-tap quick select, optional)"}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {GLOBAL_VETO_CHIPS.map((chip) => {
                const label = language === "vi" ? chip.vi : chip.en;
                const selected = globalVetos.includes(label);
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => toggleGlobalVeto(label)}
                    className={`btn-tactile rounded-full border px-3 py-1 text-xs transition ${
                      selected
                        ? "border-[#E05A47] bg-[#E05A47]/15 font-medium text-[#C44432] dark:text-[#F07D6C]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* General extra note */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              <ScrambleText text={L.extraNotesLabel} />
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setShowEmptyContextNudge(false);
              }}
              placeholder={L.notePlaceholder}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          {showEmptyContextNudge && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D98A2B]/40 bg-[#D98A2B]/12 px-4 py-3 text-xs text-[#A86619] dark:text-[#E8A756]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {language === "vi"
                    ? "Bạn chưa chọn lý do thích/ghét nào — bấm nhanh 1–2 thẻ gợi ý ở trên sẽ giúp AI lọc nhạc chuẩn hơn gấp đôi!"
                    : "You haven't picked any tags or feelings yet — tapping 1–2 quick chips above helps AI match your taste much better!"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleBuildFromLinks(true)}
                className="btn-tactile shrink-0 rounded-lg border border-[#D98A2B]/45 bg-[var(--bg-surface)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)]"
              >
                {language === "vi" ? "Vẫn tạo luôn" : "Build anyway"}
              </button>
            </div>
          )}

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

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => void handleBuildFromLinks(false)}
              disabled={loading || !ready || otherJobRunning}
              onMouseEnter={() => setHoverBuild(true)}
              onMouseLeave={() => setHoverBuild(false)}
              className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <SparkleTwinkleIcon hovered={hoverBuild} className="h-4 w-4" />
              )}
              <ScrambleText text={L.buildDnaBtn} />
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
        </div>
      ) : (
        <div
          key="ob-import"
          className="animate-view-enter liquid-surface space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
        >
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
