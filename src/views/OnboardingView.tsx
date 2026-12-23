import {
  AlertTriangle,
  ArrowLeft,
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
  SearchLensIcon,
  SlidersTuneIcon,
  SparkleTwinkleIcon,
  StopSquareIcon,
} from "../components/AnimatedIcons";
import { ScrambleText } from "../components/ScrambleText";
import { SegmentedControl } from "../components/SegmentedControl";
import { t } from "../i18n";
import { streamSsePost } from "../lib/sse";
import type {
  ActiveJobState,
  CoreTasteProfile,
  ExplorationAppetite,
  Language,
  PriorityWeights,
  SystemStatus,
  UsageSnapshot,
  VocalGenderPreference,
} from "../types";

interface OnboardingTrackRow {
  id: string;
  url: string;
  titlePreview?: string;
  tags: string[];
  note: string;
}

interface SearchCandidate {
  videoId: string;
  url: string;
  title: string;
  channel: string;
  durationText: string;
  thumbnail: string;
}

const MUSIC_SCENE_OPTIONS = [
  { id: "Nhạc Việt", vi: "Nhạc Việt (V-Pop / Indie / Rap / R&B / Remix)", en: "Vietnamese (V-Pop / Indie / Rap / R&B)" },
  { id: "US-UK", vi: "Âu Mỹ (US-UK)", en: "US-UK (English)" },
  { id: "K-Pop", vi: "Hàn Quốc (K-Pop / K-R&B)", en: "Korean (K-Pop / K-R&B)" },
  { id: "J-Pop", vi: "Nhật Bản (J-Pop / City Pop)", en: "Japanese (J-Pop / City Pop)" },
  { id: "C-Pop", vi: "Hoa Ngữ (C-Pop)", en: "Chinese (C-Pop)" },
  { id: "Instrumental", vi: "Không lời / Lo-fi", en: "Instrumental / Lo-fi" },
];

const CORE_GENRE_OPTIONS = [
  { id: "Pop / Ballad", vi: "Pop / Ballad", en: "Pop / Ballad" },
  { id: "R&B / Soul", vi: "R&B / Soul", en: "R&B / Soul" },
  { id: "Indie / Alternative", vi: "Indie / Alternative", en: "Indie / Alternative" },
  { id: "Melodic Rap / Hip-hop", vi: "Melodic Rap / Hip-hop", en: "Melodic Rap / Hip-hop" },
  { id: "Electronic / UK Garage / House", vi: "Electronic / UK Garage / House", en: "Electronic / UK Garage / House" },
  { id: "Lo-fi / Chill", vi: "Lo-fi / Chill", en: "Lo-fi / Chill" },
  { id: "Acoustic / Folk", vi: "Acoustic / Folk", en: "Acoustic / Folk" },
  { id: "Rock / Pop-Rock", vi: "Rock / Pop-Rock", en: "Rock / Pop-Rock" },
  { id: "Remix sạch / Club", vi: "Remix sạch / Club", en: "Clean Remix / Club" },
];

const ERA_OPTIONS = [
  { id: "2020s", vi: "Mới / Hiện đại (2020s)", en: "Modern (2020s)" },
  { id: "2010s", vi: "Thập niên 2010s", en: "2010s" },
  { id: "90s-2000s", vi: "Hoài niệm (90s–2000s)", en: "Nostalgic (90s–2000s)" },
  { id: "any_era", vi: "Không giới hạn thời đại", en: "Any era" },
];

const VOCAL_OPTIONS = [
  { id: "smooth_vocal", vi: "Giọng êm ấm / Dễ nghe", en: "Warm / Smooth vocal" },
  { id: "airy_vocal", vi: "Giọng bay bổng / Ma mị", en: "Airy / Dreamy vocal" },
  { id: "powerful_vocal", vi: "Giọng nội lực / Giàu cảm xúc", en: "Powerful / Emotional vocal" },
  { id: "melodic_rap", vi: "Chấp nhận Melodic Rap", en: "Open to Melodic Rap" },
  { id: "no_rap", vi: "Hát thuần (không rap)", en: "Pure singing (no rap)" },
  { id: "clean_mix", vi: "Mix sạch / Ít hiệu ứng", en: "Clean mix / Minimal FX" },
];

const PRIORITY_PRESETS: Array<{
  id: string;
  vi: string;
  en: string;
  weights: PriorityWeights;
}> = [
  {
    id: "melody_first",
    vi: "Giai điệu là vua",
    en: "Melody First",
    weights: { melody: 45, beat: 25, vocal: 20, lyric: 10 },
  },
  {
    id: "beat_drop",
    vi: "Beat & Drop cuốn",
    en: "Beat & Drop Driven",
    weights: { melody: 25, beat: 45, vocal: 20, lyric: 10 },
  },
  {
    id: "vocal_lyric",
    vi: "Giọng hát & Ca từ",
    en: "Vocal & Lyric",
    weights: { melody: 25, beat: 15, vocal: 35, lyric: 25 },
  },
  {
    id: "balanced",
    vi: "Cân bằng hài hòa",
    en: "Balanced Mix",
    weights: { melody: 30, beat: 30, vocal: 25, lyric: 15 },
  },
];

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

const SOFT_DISLIKE_CHIPS: Array<{ id: string; vi: string; en: string }> = [
  { id: "long_intro_20", vi: "Intro hơi dài (>20s)", en: "Slightly long intro (>20s)" },
  { id: "repetitive_hook", vi: "Điệp khúc lặp hơi nhiều", en: "Slightly repetitive hook" },
  { id: "live_crowd", vi: "Bản live có tiếng ồn khán giả", en: "Live audio with crowd noise" },
  { id: "heavy_bass", vi: "Bass hơi nặng tai", en: "Slightly heavy sub-bass" },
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
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [stage, setStage] = useState<"form" | "sucking" | "vortex" | "reveal">("form");
  const [revealedDna, setRevealedDna] = useState("");

  // Step 1: Core Musical Axes (Scene/Origin, Strict Lock, Genres, Era, Tempo, Vocal)
  const [preferredLanguages, setPreferredLanguages] = useState<string[]>(() => [
    language === "vi" ? "Nhạc Việt" : "US-UK",
  ]);
  const [strictLanguageLock, setStrictLanguageLock] = useState(true);
  const [allowLocalArtistsInEnglish, setAllowLocalArtistsInEnglish] = useState(true);
  const [coreGenres, setCoreGenres] = useState<string[]>([]);
  const [eras, setEras] = useState<string[]>(["2020s"]);
  const [priorityWeights, setPriorityWeights] = useState<PriorityWeights>({
    melody: 35,
    beat: 30,
    vocal: 25,
    lyric: 10,
  });
  const [energyRange, setEnergyRange] = useState<"low" | "medium" | "medium-high" | "high" | "varied">("medium-high");
  const [hookSpeed, setHookSpeed] = useState<"instant_5_10s" | "moderate_15_25s" | "slow_build_ok">("instant_5_10s");
  const [vocalGender, setVocalGender] = useState<VocalGenderPreference>("any");
  const [vocalPrefs, setVocalPrefs] = useState<string[]>([]);
  const [explorationAppetite, setExplorationAppetite] = useState<ExplorationAppetite>("balanced");

  // Step 2: Hard Vetos & Soft Dislikes
  const [globalVetos, setGlobalVetos] = useState<string[]>([]);
  const [customVetoInput, setCustomVetoInput] = useState("");
  const [softDislikes, setSoftDislikes] = useState<string[]>([]);

  // Step 3: Seed Artists & Reference Tracks
  const [seedArtists, setSeedArtists] = useState<string[]>([]);
  const [artistInput, setArtistInput] = useState("");
  const [likedRows, setLikedRows] = useState<OnboardingTrackRow[]>([makeRow(), makeRow()]);
  const [dislikedRows, setDislikedRows] = useState<OnboardingTrackRow[]>([makeRow()]);
  const [notes, setNotes] = useState("");

  // Quick YouTube search state per row
  const [searchingRowId, setSearchingRowId] = useState<string | null>(null);
  const [searchResultsByRow, setSearchResultsByRow] = useState<Record<string, SearchCandidate[]>>({});
  const [openSearchRowId, setOpenSearchRowId] = useState<string | null>(null);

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
  const [hoverSearchRow, setHoverSearchRow] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const toolsOk = Boolean(status?.ytDlp.available && status?.ffmpeg.available);
  const ready = Boolean(toolsOk && status?.apiConfigured);
  const otherJobRunning = Boolean(activeJob && activeJob.kind !== "onboarding");

  const validLikedRows = likedRows.filter((r) => r.url.trim().length > 0);
  const validDislikedRows = dislikedRows.filter((r) => r.url.trim().length > 0);

  const hasAnyUserContext =
    preferredLanguages.length > 0 ||
    coreGenres.length > 0 ||
    vocalPrefs.length > 0 ||
    validLikedRows.some((r) => r.tags.length > 0 || r.note.trim().length > 0) ||
    validDislikedRows.some((r) => r.tags.length > 0 || r.note.trim().length > 0) ||
    globalVetos.length > 0 ||
    notes.trim().length > 0;

  const toggleChip = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    value: string
  ) => {
    setter((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
    setShowEmptyContextNudge(false);
  };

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

  const handleQuickSearch = async (row: OnboardingTrackRow) => {
    const query = row.url.trim();
    if (!query || query.startsWith("http://") || query.startsWith("https://")) return;
    setSearchingRowId(row.id);
    setError("");
    try {
      const res = await fetch(`/api/media/search?q=${encodeURIComponent(query)}`);
      const data = (await res.json()) as { results?: SearchCandidate[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Search failed");
      setSearchResultsByRow((prev) => ({ ...prev, [row.id]: data.results || [] }));
      setOpenSearchRowId(row.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setSearchingRowId(null);
    }
  };

  const addCustomVeto = () => {
    const v = customVetoInput.trim();
    if (!v) return;
    if (!globalVetos.includes(v)) {
      setGlobalVetos((prev) => [...prev, v]);
    }
    setCustomVetoInput("");
  };

  const addSeedArtist = () => {
    const parts = artistInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setSeedArtists((prev) => {
      const set = new Set(prev.map((x) => x.toLowerCase()));
      const next = [...prev];
      for (const p of parts) {
        if (!set.has(p.toLowerCase())) {
          set.add(p.toLowerCase());
          next.push(p);
        }
      }
      return next;
    });
    setArtistInput("");
  };

  const handleStop = () => {
    abortRef.current?.abort();
    void fetch("/api/jobs/cancel", { method: "POST" });
    setStage("form");
  };

  const handleBuildFromLinks = async (bypassNudge = false) => {
    if (!ready || otherJobRunning) return;
    setError("");

    const looksLikeUrl = (u: string) =>
      u.includes("youtube.com") || u.includes("youtu.be") || /^[a-zA-Z0-9_-]{11}$/.test(u.trim());

    const invalidRow = [...validLikedRows, ...validDislikedRows].find((r) => !looksLikeUrl(r.url));
    if (invalidRow) {
      setError(
        language === "vi"
          ? `Ô "${invalidRow.url}" chưa phải link YouTube — hãy bấm nút Tìm bên cạnh để chọn bài hát!`
          : `"${invalidRow.url}" is not a YouTube link yet — click Search next to it to pick a track!`
      );
      return;
    }

    if (validLikedRows.length === 0) {
      setError(
        language === "vi"
          ? "Vui lòng chọn ít nhất 1 bài hát bạn thích để AI nghe và phân tích."
          : "Please pick at least 1 liked track so AI can listen and analyze."
      );
      return;
    }

    if (!bypassNudge && !hasAnyUserContext) {
      setShowEmptyContextNudge(true);
      return;
    }
    setShowEmptyContextNudge(false);

    const hasVietnameseScene = preferredLanguages.some((s) => /việt|viet|v-pop/i.test(s));
    const structuredInput: Partial<CoreTasteProfile> = {
      languages: {
        preferred: preferredLanguages,
        openTo: [],
        avoid: [],
        strictLanguageLock,
        allowLocalArtistsInEnglish: hasVietnameseScene ? allowLocalArtistsInEnglish : false,
      },
      priorityWeights,
      sonicProfile: {
        energyRange,
        hookSpeed,
        coreGenres,
        eras,
        vocalGender,
        productionStyle: [],
        vocalPreference: vocalPrefs,
        contexts: [],
        extraNotes: [],
      },
      explorationAppetite,
      hardVetos: globalVetos,
      softDislikes,
      seedEntities: {
        artists: seedArtists,
        producers: [],
        subgenres: coreGenres,
      },
    };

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
          structuredInput,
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

  const renderTrackRow = (
    row: OnboardingTrackRow,
    idx: number,
    kind: "liked" | "disliked",
    setter: React.Dispatch<React.SetStateAction<OnboardingTrackRow[]>>,
    chips: Array<{ id: string; vi: string; en: string }>,
    minRows: number
  ) => {
    const isLiked = kind === "liked";
    const isUrl =
      row.url.trim().startsWith("http://") || row.url.trim().startsWith("https://");
    const candidates = searchResultsByRow[row.id] || [];
    const showDropdown = openSearchRowId === row.id && candidates.length > 0;

    return (
      <div
        key={row.id}
        className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 p-3"
      >
        <div className="relative flex items-center gap-2">
          <span
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
              isLiked
                ? "bg-[#4E8B6E]/15 text-[#3B7358] dark:text-[#6EB593]"
                : "bg-[#E05A47]/15 text-[#C44432] dark:text-[#F07D6C]"
            }`}
          >
            {idx + 1}
          </span>
          <input
            type="text"
            value={row.url}
            onChange={(e) => {
              updateRow(setter, row.id, { url: e.target.value, titlePreview: undefined });
              if (openSearchRowId === row.id) setOpenSearchRowId(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !isUrl && row.url.trim()) {
                e.preventDefault();
                void handleQuickSearch(row);
              }
            }}
            onPaste={(e) => handleMultiPaste(e, isLiked ? likedRows : dislikedRows, setter, row.id, isLiked ? 5 : 3)}
            placeholder={L.searchSongPlaceholder}
            className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
          {!isUrl && row.url.trim().length > 0 && (
            <button
              type="button"
              onClick={() => void handleQuickSearch(row)}
              disabled={searchingRowId === row.id}
              onMouseEnter={() => setHoverSearchRow(row.id)}
              onMouseLeave={() => setHoverSearchRow(null)}
              className="btn-tactile inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent)]/12 px-2.5 py-1.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent)]/20 disabled:opacity-50"
            >
              {searchingRowId === row.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <SearchLensIcon hovered={hoverSearchRow === row.id} className="h-3.5 w-3.5" />
              )}
              {L.searchBtn}
            </button>
          )}
          {(isLiked ? likedRows : dislikedRows).length > minRows && (
            <button
              type="button"
              onClick={() => setter((prev) => prev.filter((r) => r.id !== row.id))}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {showDropdown && (
            <div className="absolute top-full right-0 left-7 z-20 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 shadow-xl">
              <div className="flex items-center justify-between px-2 py-1 text-[10px] font-medium text-[var(--text-muted)]">
                <span>{language === "vi" ? "Chọn đúng bài hát:" : "Pick matching track:"}</span>
                <button
                  type="button"
                  onClick={() => setOpenSearchRowId(null)}
                  className="hover:text-[var(--text-primary)]"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
              {candidates.map((c) => (
                <button
                  key={c.videoId}
                  type="button"
                  onClick={() => {
                    updateRow(setter, row.id, { url: c.url, titlePreview: `${c.title} — ${c.channel}` });
                    setOpenSearchRowId(null);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition hover:bg-[var(--bg-hover)]"
                >
                  <img
                    src={c.thumbnail}
                    alt={c.title}
                    className="h-9 w-12 shrink-0 rounded object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-[var(--text-primary)]">{c.title}</div>
                    <div className="truncate text-[11px] text-[var(--text-muted)]">
                      {c.channel} • {c.durationText}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {row.titlePreview && (
          <div className="pl-7 text-[11px] font-medium text-[#3B7358] dark:text-[#6EB593]">
            ✓ {row.titlePreview}
          </div>
        )}

        <div className="flex flex-wrap gap-1.5 pl-7">
          {chips.map((chip) => {
            const label = language === "vi" ? chip.vi : chip.en;
            const selected = row.tags.includes(label);
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => toggleRowTag(setter, row.id, label)}
                className={`btn-tactile rounded-full border px-2.5 py-0.5 text-[11px] transition ${
                  selected
                    ? isLiked
                      ? "border-[#4E8B6E] bg-[#4E8B6E]/15 font-medium text-[#3B7358] dark:text-[#6EB593]"
                      : "border-[#E05A47] bg-[#E05A47]/15 font-medium text-[#C44432] dark:text-[#F07D6C]"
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
            onChange={(e) => updateRow(setter, row.id, { note: e.target.value })}
            placeholder={
              isLiked
                ? language === "vi"
                  ? "Ghi chú thêm: đoạn nào làm bạn thích? (tùy chọn)"
                  : "Extra note: what stood out? (optional)"
                : language === "vi"
                ? "Đoạn nào làm bạn thấy khó chịu? (tùy chọn)"
                : "What part turned you off? (optional)"
            }
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>
      </div>
    );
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
          data-tour="onboarding-liked"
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

          {/* Wizard Step Indicator */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { step: 1, label: L.wizardStep1 },
                { step: 2, label: L.wizardStep2 },
                { step: 3, label: L.wizardStep3 },
              ] as const
            ).map((item) => {
              const active = wizardStep === item.step;
              const passed = wizardStep > item.step;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => setWizardStep(item.step)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                    active
                      ? "border-[var(--accent)] bg-[var(--accent)]/12 font-semibold text-[var(--text-primary)]"
                      : passed
                      ? "border-[#4E8B6E]/35 bg-[#4E8B6E]/10 text-[#3B7358] dark:text-[#6EB593]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      active
                        ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                        : passed
                        ? "bg-[#4E8B6E] text-white"
                        : "bg-[var(--bg-surface)] text-[var(--text-muted)]"
                    }`}
                  >
                    {item.step}
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          {wizardStep === 1 && (
            <div className="animate-view-enter space-y-5">
              {/* 1. Music Scenes / Origins + Strict Region Lock */}
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-[var(--text-primary)]">
                  {language === "vi"
                    ? "1. Cảnh nhạc / Xuất xứ bạn nghe (chọn đúng vùng muốn AI tìm)"
                    : "1. Music Scenes & Origins"}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {MUSIC_SCENE_OPTIONS.map((opt) => {
                    const selected = preferredLanguages.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleChip(setPreferredLanguages, opt.id)}
                        className={`btn-tactile rounded-full border px-3 py-1 text-xs transition ${
                          selected
                            ? "border-[var(--accent)] bg-[var(--accent)]/15 font-medium text-[var(--accent)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {language === "vi" ? opt.vi : opt.en}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 py-2 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 text-[var(--text-primary)] select-none">
                    <input
                      type="checkbox"
                      checked={strictLanguageLock}
                      onChange={(e) => setStrictLanguageLock(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
                    />
                    <span>
                      {language === "vi"
                        ? "Khóa cứng vùng đã chọn (loại thẳng nhạc ngoài vùng như Ấn Độ / quốc tế lạ)"
                        : "Strict region lock (reject tracks outside selected scenes)"}
                    </span>
                  </label>
                  {preferredLanguages.some((s) => /việt|viet|v-pop/i.test(s)) && (
                    <label className="flex cursor-pointer items-center gap-2 text-[var(--text-secondary)] select-none">
                      <input
                        type="checkbox"
                        checked={allowLocalArtistsInEnglish}
                        onChange={(e) => setAllowLocalArtistsInEnglish(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
                      />
                      <span>
                        {language === "vi"
                          ? "Chấp nhận nghệ sĩ Việt hát tiếng Anh"
                          : "Allow Vietnamese artists singing in English"}
                      </span>
                    </label>
                  )}
                </div>
              </div>

              {/* 2. Core Genres & Era */}
              <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[var(--text-primary)]">
                    {language === "vi"
                      ? "2. Thể loại / Màu âm thanh cốt lõi (chọn 1–4 thể loại)"
                      : "2. Core Genres & Sound"}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {CORE_GENRE_OPTIONS.map((opt) => {
                      const selected = coreGenres.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleChip(setCoreGenres, opt.id)}
                          className={`btn-tactile rounded-full border px-3 py-1 text-xs transition ${
                            selected
                              ? "border-[#4E8B6E] bg-[#4E8B6E]/15 font-medium text-[#3B7358] dark:text-[#6EB593]"
                              : "border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {language === "vi" ? opt.vi : opt.en}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {language === "vi" ? "Thời đại nhạc ưu tiên" : "Preferred Era"}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ERA_OPTIONS.map((opt) => {
                      const selected = eras.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleChip(setEras, opt.id)}
                          className={`btn-tactile rounded-full border px-2.5 py-1 text-[11px] transition ${
                            selected
                              ? "border-[var(--accent)] bg-[var(--accent)]/15 font-medium text-[var(--accent)]"
                              : "border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {language === "vi" ? opt.vi : opt.en}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 3. Priority Weights */}
              <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                    <SlidersTuneIcon hovered={false} className="h-3.5 w-3.5 text-[var(--accent)]" />
                    {language === "vi"
                      ? "3. Khi nghe một bài hát, bạn ưu tiên yếu tố nào?"
                      : "3. What matters most to you in a song?"}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PRIORITY_PRESETS.map((p) => {
                    const isActive =
                      p.weights.melody === priorityWeights.melody &&
                      p.weights.beat === priorityWeights.beat &&
                      p.weights.vocal === priorityWeights.vocal;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPriorityWeights(p.weights)}
                        className={`btn-tactile rounded-xl border px-3 py-1.5 text-xs transition ${
                          isActive
                            ? "border-[var(--accent)] bg-[var(--accent)]/15 font-semibold text-[var(--accent)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {language === "vi" ? p.vi : p.en}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-4 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 p-2.5 text-center text-[11px]">
                  <div>
                    <div className="text-[var(--text-muted)]">Melody</div>
                    <div className="font-semibold text-[var(--text-primary)]">{priorityWeights.melody}%</div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)]">Beat</div>
                    <div className="font-semibold text-[var(--text-primary)]">{priorityWeights.beat}%</div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)]">Vocal</div>
                    <div className="font-semibold text-[var(--text-primary)]">{priorityWeights.vocal}%</div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)]">Lyric</div>
                    <div className="font-semibold text-[var(--text-primary)]">{priorityWeights.lyric}%</div>
                  </div>
                </div>
              </div>

              {/* 4. Tempo, Hook, Vocal Gender & Style */}
              <div className="grid gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {language === "vi" ? "Nhịp độ / Năng lượng" : "Tempo / Energy"}
                  </label>
                  <select
                    value={energyRange}
                    onChange={(e) => setEnergyRange(e.target.value as typeof energyRange)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2.5 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
                  >
                    <option value="low">{language === "vi" ? "Chậm rãi / Chill" : "Low / Chill"}</option>
                    <option value="medium">{language === "vi" ? "Vừa nhịp" : "Medium"}</option>
                    <option value="medium-high">{language === "vi" ? "Vừa–Sôi động" : "Medium-High"}</option>
                    <option value="high">{language === "vi" ? "Sôi động / High" : "High / Hype"}</option>
                    <option value="varied">{language === "vi" ? "Linh hoạt" : "Varied"}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {language === "vi" ? "Cách vào bài (Hook)" : "Hook Speed"}
                  </label>
                  <select
                    value={hookSpeed}
                    onChange={(e) => setHookSpeed(e.target.value as typeof hookSpeed)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2.5 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
                  >
                    <option value="instant_5_10s">{language === "vi" ? "Cuốn ngay 5-10s đầu" : "Instant 5-10s hook"}</option>
                    <option value="moderate_15_25s">{language === "vi" ? "Vừa (15-25s)" : "Moderate (15-25s)"}</option>
                    <option value="slow_build_ok">{language === "vi" ? "Intro chậm vẫn ổn" : "Slow build ok"}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {language === "vi" ? "Giới tính giọng" : "Vocal Gender"}
                  </label>
                  <select
                    value={vocalGender}
                    onChange={(e) => setVocalGender(e.target.value as VocalGenderPreference)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2.5 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
                  >
                    <option value="any">{language === "vi" ? "Không quan trọng" : "Any"}</option>
                    <option value="female">{language === "vi" ? "Ưu tiên giọng Nữ" : "Female vocals"}</option>
                    <option value="male">{language === "vi" ? "Ưu tiên giọng Nam" : "Male vocals"}</option>
                    <option value="duet">{language === "vi" ? "Song ca / Nhóm" : "Duet / Group"}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {language === "vi" ? "Độ khám phá nhạc mới" : "Exploration"}
                  </label>
                  <select
                    value={explorationAppetite}
                    onChange={(e) => setExplorationAppetite(e.target.value as ExplorationAppetite)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2.5 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
                  >
                    <option value="safe">{language === "vi" ? "An toàn (đúng gu ruột)" : "Safe (close to seeds)"}</option>
                    <option value="balanced">{language === "vi" ? "Cân bằng" : "Balanced"}</option>
                    <option value="adventurous">{language === "vi" ? "Thích tìm cái mới lạ" : "Adventurous"}</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                <label className="block text-xs font-semibold text-[var(--text-primary)]">
                  {language === "vi" ? "4. Màu giọng hát & cách xử lý rap/mix" : "4. Vocal character & mix style"}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {VOCAL_OPTIONS.map((opt) => {
                    const label = language === "vi" ? opt.vi : opt.en;
                    const selected = vocalPrefs.includes(label);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleChip(setVocalPrefs, label)}
                        className={`btn-tactile rounded-full border px-3 py-1 text-xs transition ${
                          selected
                            ? "border-[var(--accent)] bg-[var(--accent)]/15 font-medium text-[var(--accent)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setWizardStep(2)}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                >
                  {L.nextStepBtn}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {wizardStep === 2 && (
            <div className="animate-view-enter space-y-5">
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <ShieldAlert className="h-4 w-4 text-[#E05A47]" />
                  <span>
                    {language === "vi"
                      ? "Hard Veto — Những thứ khiến bạn bấm qua bài ngay lập tức (Loại thẳng)"
                      : "Hard Veto — Instant-skip dealbreakers"}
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
                        onClick={() => toggleChip(setGlobalVetos, label)}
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
                  {globalVetos
                    .filter((v) => !GLOBAL_VETO_CHIPS.some((c) => (language === "vi" ? c.vi : c.en) === v))
                    .map((custom) => (
                      <button
                        key={custom}
                        type="button"
                        onClick={() => toggleChip(setGlobalVetos, custom)}
                        className="btn-tactile inline-flex items-center gap-1 rounded-full border border-[#E05A47] bg-[#E05A47]/15 px-3 py-1 text-xs font-medium text-[#C44432] dark:text-[#F07D6C]"
                      >
                        {custom}
                        <X className="h-3 w-3" />
                      </button>
                    ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customVetoInput}
                    onChange={(e) => setCustomVetoInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCustomVeto())}
                    placeholder={
                      language === "vi"
                        ? "Thêm lỗi Veto riêng (vd: nhạc remix quá chát)..."
                        : "Add custom dealbreaker..."
                    }
                    className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addCustomVeto}
                    className="btn-tactile rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                  >
                    + {language === "vi" ? "Thêm" : "Add"}
                  </button>
                </div>
              </div>

              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                <label className="block text-xs font-semibold text-[var(--text-primary)]">
                  {language === "vi"
                    ? "Soft Dislike — Không thích lắm nhưng bài hay vẫn nghe (Trừ nhẹ điểm)"
                    : "Soft Dislikes — Minor penalty, not an instant skip"}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {SOFT_DISLIKE_CHIPS.map((chip) => {
                    const label = language === "vi" ? chip.vi : chip.en;
                    const selected = softDislikes.includes(label);
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => toggleChip(setSoftDislikes, label)}
                        className={`btn-tactile rounded-full border px-3 py-1 text-xs transition ${
                          selected
                            ? "border-[#D98A2B] bg-[#D98A2B]/15 font-medium text-[#A86619] dark:text-[#E8A756]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setWizardStep(1)}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {L.prevStepBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setWizardStep(3)}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                >
                  {L.nextStepBtn}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {wizardStep === 3 && (
            <div className="animate-view-enter space-y-5">
              {/* Seed Artists */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[var(--text-primary)]">
                  {language === "vi"
                    ? "Nghệ sĩ / Producer ruột (tùy chọn)"
                    : "Favorite Artists / Producers (optional)"}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={artistInput}
                    onChange={(e) => setArtistInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addSeedArtist())}
                    placeholder={
                      language === "vi"
                        ? "Nhập tên nghệ sĩ rồi bấm Enter (vd: Sơn Tùng M-TP, Keshi, Touliver...)"
                        : "Type artist names and press Enter..."
                    }
                    className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addSeedArtist}
                    className="btn-tactile rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                  >
                    + {language === "vi" ? "Thêm" : "Add"}
                  </button>
                </div>
                {seedArtists.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {seedArtists.map((artist) => (
                      <span
                        key={artist}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--accent)]/35 bg-[var(--accent)]/12 px-2.5 py-0.5 text-xs font-medium text-[var(--accent)]"
                      >
                        {artist}
                        <button
                          type="button"
                          onClick={() => setSeedArtists((prev) => prev.filter((a) => a !== artist))}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Liked tracks */}
              <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-primary)]">
                      <ScrambleText text={L.likedLinksLabel} />
                    </label>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {language === "vi"
                        ? "Dán link YouTube HOẶC gõ tên bài hát rồi bấm Tìm để chọn nhanh (khuyến khích 2–5 bài)."
                        : "Paste a YouTube link OR type a song name and click Search (2–5 tracks recommended)."}
                    </p>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">{likedRows.length}/5</span>
                </div>

                <div className="space-y-2.5">
                  {likedRows.map((row, idx) =>
                    renderTrackRow(row, idx, "liked", setLikedRows, LIKED_CHIPS, 1)
                  )}
                </div>

                {likedRows.length < 5 && (
                  <button
                    type="button"
                    onClick={() => setLikedRows((prev) => [...prev, makeRow()])}
                    onMouseEnter={() => setHoverAddLiked(true)}
                    onMouseLeave={() => setHoverAddLiked(false)}
                    className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-dashed border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
                  >
                    <PlusSpringIcon hovered={hoverAddLiked} className="h-3.5 w-3.5 text-[#4E8B6E]" />
                    {language === "vi" ? "Thêm bài thích" : "Add liked track"}
                  </button>
                )}
              </div>

              {/* Disliked tracks */}
              <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-primary)]">
                      <ScrambleText text={L.dislikedLinksLabel} />
                    </label>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {language === "vi"
                        ? "Dán hoặc tìm bài bạn không thích để AI tránh lặp lại kiểu nhạc đó (tối đa 3 bài)."
                        : "Paste or search tracks you dislike so AI avoids that sound (max 3)."}
                    </p>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">{dislikedRows.length}/3</span>
                </div>

                <div className="space-y-2.5">
                  {dislikedRows.map((row, idx) =>
                    renderTrackRow(row, idx, "disliked", setDislikedRows, DISLIKED_CHIPS, 0)
                  )}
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

              {/* Extra note */}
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

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWizardStep(2)}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {L.prevStepBtn}
                </button>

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
            </div>
          )}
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
