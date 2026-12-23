import {
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { UndoArcIcon } from "../components/AnimatedIcons";
import { ScrambleText } from "../components/ScrambleText";
import { SegmentedControl } from "../components/SegmentedControl";
import { TasteProbeCard } from "../components/TasteProbeCard";
import { t } from "../i18n";
import type {
  ActiveJobState,
  ChatMessage,
  CoreTasteProfile,
  ExplorationAppetite,
  Language,
  Playlist,
} from "../types";

interface ChatProfileViewProps {
  language: Language;
  activeJob?: ActiveJobState | null;
  playlists: Playlist[];
  activePlaylistId: string;
  onRefreshPlaylists: () => void;
}

export function ChatProfileView({
  language,
  activeJob = null,
  playlists,
  activePlaylistId,
  onRefreshPlaylists,
}: ChatProfileViewProps) {
  const L = t(language);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const [selectedFile, setSelectedFile] = useState<string>("core");
  const [coreViewMode, setCoreViewMode] = useState<"visual" | "raw">("visual");
  const [fileContent, setFileContent] = useState("");
  const [structured, setStructured] = useState<CoreTasteProfile | null>(null);
  const [pendingSignalsCount, setPendingSignalsCount] = useState(0);
  const [syncingSignals, setSyncingSignals] = useState(false);
  const [showChangeLog, setShowChangeLog] = useState(false);
  const [hoverUndoId, setHoverUndoId] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  // Inline chip inputs for Visual DNA editor
  const [newLang, setNewLang] = useState("");
  const [newVeto, setNewVeto] = useState("");
  const [newSoftDislike, setNewSoftDislike] = useState("");
  const [newArtist, setNewArtist] = useState("");
  const [newSubgenre, setNewSubgenre] = useState("");

  const loadChat = async () => {
    const res = await fetch("/api/chat");
    setMessages((await res.json()) as ChatMessage[]);
  };

  const loadProfileFile = async (target: string) => {
    if (target === "core") {
      const res = await fetch("/api/profile");
      const data = (await res.json()) as {
        content: string;
        structured?: CoreTasteProfile | null;
        pendingSignalsCount?: number;
      };
      setFileContent(data.content || "");
      setStructured(data.structured || null);
      setPendingSignalsCount(data.pendingSignalsCount || 0);
      if (!data.structured) {
        setCoreViewMode("raw");
      }
    } else {
      const p = playlists.find((item) => item.id === target);
      if (p) {
        setFileContent(p.profileContent);
      }
    }
  };

  useEffect(() => {
    void loadChat();
  }, []);

  useEffect(() => {
    void loadProfileFile(selectedFile);
  }, [selectedFile, playlists]);

  const handleSend = async () => {
    if (!input.trim() || sending) return;
    const text = input.trim();
    setInput("");
    setSending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          playlistId: activePlaylistId || undefined,
        }),
      });
      const data = (await res.json()) as { messages?: ChatMessage[] };
      if (data.messages) {
        setMessages(data.messages);
      }
    } finally {
      setSending(false);
    }
  };

  const handleApplyDna = async (msgId: string) => {
    const res = await fetch(`/api/chat/${msgId}/apply-dna`, { method: "POST" });
    const data = (await res.json()) as { messages?: ChatMessage[] };
    if (data.messages) setMessages(data.messages);
    if (selectedFile === "core") {
      await loadProfileFile("core");
    }
  };

  const isCoreLockedByOnboarding = activeJob?.kind === "onboarding" && selectedFile === "core";

  const handleSaveFile = async () => {
    if (isCoreLockedByOnboarding) return;
    if (selectedFile === "core") {
      if (coreViewMode === "visual" && structured) {
        const res = await fetch("/api/profile/structured", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ profile: structured }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { profile: CoreTasteProfile; content: string };
        setStructured(data.profile);
        setFileContent(data.content);
      } else {
        const res = await fetch("/api/profile", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: fileContent }),
        });
        if (!res.ok) return;
      }
    } else {
      await fetch(`/api/playlists/${selectedFile}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profileContent: fileContent }),
      });
      onRefreshPlaylists();
    }
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  const handleClearChat = async () => {
    await fetch("/api/chat", { method: "DELETE" });
    setMessages([]);
  };

  const handleSyncSignalsNow = async () => {
    if (syncingSignals) return;
    setSyncingSignals(true);
    try {
      await fetch("/api/signals/flush", { method: "POST" });
      await loadProfileFile("core");
    } finally {
      setSyncingSignals(false);
    }
  };

  const handleResolvePending = async (entryId: string, action: "approve" | "dismiss") => {
    const res = await fetch(`/api/profile/changelog/${entryId}/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      const data = (await res.json()) as { profile: CoreTasteProfile; content: string };
      setStructured(data.profile);
      setFileContent(data.content);
    }
  };

  const handleRevertEntry = async (entryId: string) => {
    const res = await fetch(`/api/profile/changelog/${entryId}/revert`, {
      method: "POST",
    });
    if (res.ok) {
      const data = (await res.json()) as { profile: CoreTasteProfile; content: string };
      setStructured(data.profile);
      setFileContent(data.content);
    }
  };

  const pendingApprovals = (structured?.changeLog || []).filter((e) => e.status === "pending");
  const historyEntries = (structured?.changeLog || []).filter((e) => e.status !== "pending");

  const addChipToStructured = (
    updater: (prev: CoreTasteProfile) => CoreTasteProfile,
    clearFn: () => void
  ) => {
    if (!structured) return;
    setStructured(updater(structured));
    clearFn();
  };

  return (
    <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-2">
      {/* Left: AI Taste Coach Chat */}
      <div className="liquid-surface flex h-[calc(100vh-11rem)] flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            <ScrambleText text={L.chatTitle} />
          </h2>
          <button
            onClick={handleClearChat}
            className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-[#D94848]/30 bg-[#D94848]/10 px-2.5 py-1 text-xs font-medium text-[#C53838] hover:bg-[#D94848]/18 dark:text-[#F07878]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <ScrambleText text={L.clearChat} />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-[var(--accent)] font-medium text-[var(--accent-fg)]"
                    : "bg-[var(--bg-muted)] text-[var(--text-primary)]"
                }`}
              >
                {m.content}
              </div>

              {m.suggestedDnaUpdate && (
                <button
                  onClick={() => handleApplyDna(m.id)}
                  disabled={m.appliedUpdate}
                  className={`btn-tactile mt-2 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium ${
                    m.appliedUpdate
                      ? "bg-[#4E8B6E]/14 text-[#3B7358] dark:text-[#6EB593]"
                      : "border border-[#4E8B6E]/30 bg-[#4E8B6E]/12 text-[#3B7358] hover:bg-[#4E8B6E]/20 dark:text-[#6EB593]"
                  }`}
                >
                  {m.appliedUpdate ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <ScrambleText text={m.appliedUpdate ? L.appliedDnaUpdate : L.applyDnaUpdate} />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="flex gap-2 border-t border-[var(--border-subtle)] p-4">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSend()}
            placeholder={L.chatPlaceholder}
            className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-4 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
          <button
            onClick={handleSend}
            disabled={sending}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <ScrambleText text={L.sendBtn} />
          </button>
        </div>
      </div>

      {/* Right: Visual DNA Cards + Raw Markdown Editor */}
      <div className="liquid-surface flex h-[calc(100vh-11rem)] flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            <ScrambleText text={L.profileEditorTitle} />
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedFile}
              onChange={(e) => setSelectedFile(e.target.value)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none"
            >
              <option value="core">{L.evaluateBaseProfile}</option>
              {playlists.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              onClick={handleSaveFile}
              disabled={isCoreLockedByOnboarding}
              title={
                isCoreLockedByOnboarding
                  ? language === "vi"
                    ? "Đang tạo hồ sơ gu gốc — tạm khóa lưu để tránh ghi đè"
                    : "Taste DNA setup is running — saving is temporarily locked"
                  : undefined
              }
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[#4E8B6E]/30 bg-[#4E8B6E]/12 px-3 py-1.5 text-xs font-medium text-[#3B7358] hover:bg-[#4E8B6E]/20 disabled:opacity-50 dark:text-[#6EB593]"
            >
              {savedToast ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <ScrambleText text={savedToast ? L.savedToast : L.saveFileBtn} />
            </button>
          </div>
        </div>

        {selectedFile === "core" && structured && (
          <div className="border-b border-[var(--border-subtle)] px-5 py-2.5">
            <SegmentedControl
              fullWidth
              value={coreViewMode}
              onChange={setCoreViewMode}
              options={[
                { value: "visual", label: L.visualDnaTab },
                { value: "raw", label: L.rawMarkdownTab },
              ]}
            />
          </div>
        )}

        {isCoreLockedByOnboarding && (
          <div className="border-b border-[#D98A2B]/30 bg-[#D98A2B]/10 px-5 py-2 text-[11px] text-[#A86619] dark:text-[#E8A756]">
            {language === "vi"
              ? "Đang tạo hồ sơ gu gốc ở nền — nút Lưu tạm khóa để tránh bị ghi đè khi hoàn tất."
              : "Taste DNA setup is running in the background — Save is paused to prevent overwriting."}
          </div>
        )}

        {selectedFile === "core" && coreViewMode === "visual" && structured ? (
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {/* Taste Clarity + Queued Signals */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {L.tasteClarityLabel}:{" "}
                  <span className="text-[var(--accent)]">{structured.confidence.overallScore}%</span>
                </span>
                {pendingSignalsCount > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {pendingSignalsCount} {L.queuedSignalsLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleSyncSignalsNow()}
                      disabled={syncingSignals}
                      className="btn-tactile rounded-lg border border-[var(--accent)]/40 bg-[var(--accent)]/12 px-2 py-0.5 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent)]/20 disabled:opacity-50"
                    >
                      {syncingSignals ? "..." : L.syncNowBtn}
                    </button>
                  </div>
                )}
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all duration-500"
                  style={{ width: `${structured.confidence.overallScore}%` }}
                />
              </div>
            </div>

            {/* Targeted Probing Card */}
            <TasteProbeCard
              language={language}
              profile={structured}
              onProfileUpdated={(updated) => {
                setStructured(updated);
                void loadProfileFile("core");
              }}
            />

            {/* Pending Major Approvals */}
            {pendingApprovals.length > 0 && (
              <div className="space-y-2 rounded-xl border border-[#D98A2B]/40 bg-[#D98A2B]/10 p-3.5">
                <div className="text-xs font-semibold text-[#A86619] dark:text-[#E8A756]">
                  {L.pendingApprovalsTitle}
                </div>
                {pendingApprovals.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bg-surface)] p-2.5 text-xs"
                  >
                    <span className="text-[var(--text-primary)]">{entry.summary}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleResolvePending(entry.id, "approve")}
                        className="btn-tactile rounded-lg bg-[#4E8B6E] px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        {L.approveBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResolvePending(entry.id, "dismiss")}
                        className="btn-tactile rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] text-[var(--text-muted)]"
                      >
                        {L.dismissBtn}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Priority Weights & Exploration */}
            <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3.5">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                {language === "vi" ? "Trọng số chấm điểm & Khám phá" : "Scoring Weights & Exploration"}
              </div>
              <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                {(["melody", "beat", "vocal", "lyric"] as const).map((key) => (
                  <div key={key} className="rounded-lg bg-[var(--bg-surface)] p-2">
                    <div className="capitalize text-[var(--text-muted)]">{key}</div>
                    <div className="font-semibold text-[var(--text-primary)]">
                      {structured.priorityWeights[key]}%
                    </div>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1">
                <select
                  value={structured.sonicProfile.energyRange}
                  onChange={(e) =>
                    setStructured({
                      ...structured,
                      sonicProfile: {
                        ...structured.sonicProfile,
                        energyRange: e.target.value as CoreTasteProfile["sonicProfile"]["energyRange"],
                      },
                    })
                  }
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  <option value="low">{language === "vi" ? "Nhịp: Chậm/Chill" : "Tempo: Chill"}</option>
                  <option value="medium">{language === "vi" ? "Nhịp: Vừa" : "Tempo: Medium"}</option>
                  <option value="medium-high">{language === "vi" ? "Nhịp: Vừa-Sôi" : "Tempo: Med-High"}</option>
                  <option value="high">{language === "vi" ? "Nhịp: Sôi động" : "Tempo: High"}</option>
                  <option value="varied">{language === "vi" ? "Nhịp: Linh hoạt" : "Tempo: Varied"}</option>
                </select>
                <select
                  value={structured.sonicProfile.vocalGender || "any"}
                  onChange={(e) =>
                    setStructured({
                      ...structured,
                      sonicProfile: {
                        ...structured.sonicProfile,
                        vocalGender: e.target.value as CoreTasteProfile["sonicProfile"]["vocalGender"],
                      },
                    })
                  }
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  <option value="any">{language === "vi" ? "Giọng: Bất kỳ" : "Vocal: Any"}</option>
                  <option value="female">{language === "vi" ? "Giọng: Nữ" : "Vocal: Female"}</option>
                  <option value="male">{language === "vi" ? "Giọng: Nam" : "Vocal: Male"}</option>
                  <option value="duet">{language === "vi" ? "Giọng: Song ca" : "Vocal: Duet"}</option>
                </select>
                <select
                  value={structured.explorationAppetite}
                  onChange={(e) =>
                    setStructured({
                      ...structured,
                      explorationAppetite: e.target.value as ExplorationAppetite,
                    })
                  }
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  <option value="safe">{language === "vi" ? "Khám phá: An toàn" : "Explore: Safe"}</option>
                  <option value="balanced">{language === "vi" ? "Khám phá: Cân bằng" : "Explore: Balanced"}</option>
                  <option value="adventurous">{language === "vi" ? "Khám phá: Mới lạ" : "Explore: Adventurous"}</option>
                </select>
              </div>
              <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2">
                <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                  {language === "vi" ? "Thể loại cốt lõi" : "Core Genres"}
                </div>
                <div className="flex flex-wrap gap-1">
                  {[
                    "Pop / Ballad",
                    "R&B / Soul",
                    "Indie / Alternative",
                    "Melodic Rap / Hip-hop",
                    "Electronic / UK Garage / House",
                    "Lo-fi / Chill",
                    "Acoustic / Folk",
                    "Rock / Pop-Rock",
                    "Remix sạch / Club",
                  ].map((genre) => {
                    const active = (structured.sonicProfile.coreGenres || []).includes(genre);
                    return (
                      <button
                        key={genre}
                        type="button"
                        onClick={() => {
                          const cur = structured.sonicProfile.coreGenres || [];
                          const next = active ? cur.filter((g) => g !== genre) : [...cur, genre];
                          setStructured({
                            ...structured,
                            sonicProfile: { ...structured.sonicProfile, coreGenres: next },
                          });
                        }}
                        className={`rounded-full border px-2 py-0.5 text-[11px] transition ${
                          active
                            ? "border-[#4E8B6E] bg-[#4E8B6E]/15 font-medium text-[#3B7358] dark:text-[#6EB593]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {genre}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Music Scenes / Origins + Strict Region Lock */}
            <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3.5">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                {language === "vi" ? "Cảnh nhạc / Xuất xứ & Khóa vùng" : "Music Scenes & Region Lock"}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {structured.languages.preferred.map((lang) => (
                  <span
                    key={lang}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--accent)]/35 bg-[var(--accent)]/12 px-2.5 py-0.5 text-xs text-[var(--accent)]"
                  >
                    {lang}
                    <button
                      type="button"
                      onClick={() =>
                        setStructured({
                          ...structured,
                          languages: {
                            ...structured.languages,
                            preferred: structured.languages.preferred.filter((x) => x !== lang),
                          },
                        })
                      }
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex flex-col gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-[11px]">
                <label className="flex cursor-pointer items-center gap-2 text-[var(--text-primary)] select-none">
                  <input
                    type="checkbox"
                    checked={structured.languages.strictLanguageLock !== false}
                    onChange={(e) =>
                      setStructured({
                        ...structured,
                        languages: {
                          ...structured.languages,
                          strictLanguageLock: e.target.checked,
                        },
                      })
                    }
                    className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
                  />
                  <span>
                    {language === "vi"
                      ? "Khóa cứng vùng đã chọn (chặn nhạc ngoài vùng)"
                      : "Strict region lock (block off-scene tracks)"}
                  </span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-[var(--text-secondary)] select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(structured.languages.allowLocalArtistsInEnglish)}
                    onChange={(e) =>
                      setStructured({
                        ...structured,
                        languages: {
                          ...structured.languages,
                          allowLocalArtistsInEnglish: e.target.checked,
                        },
                      })
                    }
                    className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
                  />
                  <span>
                    {language === "vi"
                      ? "Chấp nhận nghệ sĩ Việt hát tiếng Anh"
                      : "Allow Vietnamese artists singing in English"}
                  </span>
                </label>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newLang}
                  onChange={(e) => setNewLang(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && newLang.trim()) {
                      e.preventDefault();
                      addChipToStructured(
                        (p) => ({
                          ...p,
                          languages: {
                            ...p.languages,
                            preferred: [...p.languages.preferred, newLang.trim()],
                          },
                        }),
                        () => setNewLang("")
                      );
                    }
                  }}
                  placeholder={language === "vi" ? "Thêm cảnh nhạc (VD: Nhạc Việt, US-UK)..." : "Add music scene..."}
                  className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newLang.trim()) return;
                    addChipToStructured(
                      (p) => ({
                        ...p,
                        languages: {
                          ...p.languages,
                          preferred: [...p.languages.preferred, newLang.trim()],
                        },
                      }),
                      () => setNewLang("")
                    );
                  }}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Hard Veto Gate */}
            <div className="space-y-2 rounded-xl border border-[#E05A47]/25 bg-[#E05A47]/6 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#C44432] dark:text-[#F07D6C]">
                <ShieldAlert className="h-3.5 w-3.5" />
                {language === "vi" ? "Hard Veto (Loại thẳng)" : "Hard Veto Gate"}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {structured.hardVetos.map((veto) => (
                  <span
                    key={veto}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E05A47]/35 bg-[#E05A47]/12 px-2.5 py-0.5 text-xs text-[#C44432] dark:text-[#F07D6C]"
                  >
                    {veto}
                    <button
                      type="button"
                      onClick={() =>
                        setStructured({
                          ...structured,
                          hardVetos: structured.hardVetos.filter((x) => x !== veto),
                        })
                      }
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newVeto}
                  onChange={(e) => setNewVeto(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && newVeto.trim()) {
                      e.preventDefault();
                      addChipToStructured(
                        (p) => ({ ...p, hardVetos: [...p.hardVetos, newVeto.trim()] }),
                        () => setNewVeto("")
                      );
                    }
                  }}
                  placeholder={language === "vi" ? "Thêm Hard Veto..." : "Add hard veto..."}
                  className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newVeto.trim()) return;
                    addChipToStructured(
                      (p) => ({ ...p, hardVetos: [...p.hardVetos, newVeto.trim()] }),
                      () => setNewVeto("")
                    );
                  }}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Soft Dislikes */}
            <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3.5">
              <div className="text-xs font-semibold text-[#A86619] dark:text-[#E8A756]">
                {language === "vi" ? "Soft Dislike (Trừ nhẹ)" : "Soft Dislikes"}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {structured.softDislikes.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 rounded-full border border-[#D98A2B]/35 bg-[#D98A2B]/12 px-2.5 py-0.5 text-xs text-[#A86619] dark:text-[#E8A756]"
                  >
                    {item}
                    <button
                      type="button"
                      onClick={() =>
                        setStructured({
                          ...structured,
                          softDislikes: structured.softDislikes.filter((x) => x !== item),
                        })
                      }
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newSoftDislike}
                  onChange={(e) => setNewSoftDislike(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && newSoftDislike.trim()) {
                      e.preventDefault();
                      addChipToStructured(
                        (p) => ({ ...p, softDislikes: [...p.softDislikes, newSoftDislike.trim()] }),
                        () => setNewSoftDislike("")
                      );
                    }
                  }}
                  placeholder={language === "vi" ? "Thêm Soft Dislike..." : "Add soft dislike..."}
                  className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newSoftDislike.trim()) return;
                    addChipToStructured(
                      (p) => ({ ...p, softDislikes: [...p.softDislikes, newSoftDislike.trim()] }),
                      () => setNewSoftDislike("")
                    );
                  }}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Seed Artists & Sub-genres */}
            <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3.5">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                {language === "vi" ? "Nghệ sĩ & Sub-genre hạt giống" : "Seed Artists & Sub-genres"}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {structured.seedEntities.artists.map((artist) => (
                  <span
                    key={artist}
                    className="inline-flex items-center gap-1 rounded-full border border-[#4E8B6E]/35 bg-[#4E8B6E]/12 px-2.5 py-0.5 text-xs text-[#3B7358] dark:text-[#6EB593]"
                  >
                    {artist}
                    <button
                      type="button"
                      onClick={() =>
                        setStructured({
                          ...structured,
                          seedEntities: {
                            ...structured.seedEntities,
                            artists: structured.seedEntities.artists.filter((x) => x !== artist),
                          },
                        })
                      }
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                {structured.seedEntities.subgenres.map((sg) => (
                  <span
                    key={sg}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-xs text-[var(--text-secondary)]"
                  >
                    #{sg}
                    <button
                      type="button"
                      onClick={() =>
                        setStructured({
                          ...structured,
                          seedEntities: {
                            ...structured.seedEntities,
                            subgenres: structured.seedEntities.subgenres.filter((x) => x !== sg),
                          },
                        })
                      }
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div className="flex gap-1">
                  <input
                    type="text"
                    value={newArtist}
                    onChange={(e) => setNewArtist(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newArtist.trim()) {
                        e.preventDefault();
                        addChipToStructured(
                          (p) => ({
                            ...p,
                            seedEntities: {
                              ...p.seedEntities,
                              artists: [...p.seedEntities.artists, newArtist.trim()],
                            },
                          }),
                          () => setNewArtist("")
                        );
                      }
                    }}
                    placeholder={language === "vi" ? "+ Nghệ sĩ..." : "+ Artist..."}
                    className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs focus:outline-none"
                  />
                </div>
                <div className="flex gap-1">
                  <input
                    type="text"
                    value={newSubgenre}
                    onChange={(e) => setNewSubgenre(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newSubgenre.trim()) {
                        e.preventDefault();
                        addChipToStructured(
                          (p) => ({
                            ...p,
                            seedEntities: {
                              ...p.seedEntities,
                              subgenres: [...p.seedEntities.subgenres, newSubgenre.trim()],
                            },
                          }),
                          () => setNewSubgenre("")
                        );
                      }
                    }}
                    placeholder={language === "vi" ? "+ Sub-genre..." : "+ Sub-genre..."}
                    className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Recent Change Log with 1-click Undo */}
            {historyEntries.length > 0 && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/30">
                <button
                  type="button"
                  onClick={() => setShowChangeLog((v) => !v)}
                  className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <span>
                    {L.changeLogTitle} ({historyEntries.length})
                  </span>
                  {showChangeLog ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
                {showChangeLog && (
                  <div className="space-y-1.5 border-t border-[var(--border-subtle)] p-3">
                    {historyEntries.slice(0, 8).map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px]"
                      >
                        <div className="min-w-0 flex-1">
                          <div
                            className={`truncate ${
                              entry.status === "reverted"
                                ? "line-through text-[var(--text-muted)]"
                                : "text-[var(--text-primary)]"
                            }`}
                          >
                            {entry.summary}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {new Date(entry.at).toLocaleDateString()} • {entry.source}
                          </div>
                        </div>
                        {entry.status === "applied" && entry.previousSnapshot && (
                          <button
                            type="button"
                            onClick={() => void handleRevertEntry(entry.id)}
                            onMouseEnter={() => setHoverUndoId(entry.id)}
                            onMouseLeave={() => setHoverUndoId(null)}
                            className="btn-tactile inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          >
                            <UndoArcIcon hovered={hoverUndoId === entry.id} className="h-3 w-3" />
                            {L.undoBtn}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <textarea
            value={fileContent}
            onChange={(e) => setFileContent(e.target.value)}
            className="flex-1 resize-none bg-transparent p-5 font-mono text-xs leading-relaxed text-[var(--text-primary)] focus:outline-none"
          />
        )}
      </div>
    </div>
  );
}
