import { Check, Loader2, Save, Send, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { ScrambleText } from "../components/ScrambleText";
import { t } from "../i18n";
import type { ActiveJobState, ChatMessage, Language, Playlist } from "../types";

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
  const [fileContent, setFileContent] = useState("");
  const [savedToast, setSavedToast] = useState(false);

  const loadChat = async () => {
    const res = await fetch("/api/chat");
    setMessages((await res.json()) as ChatMessage[]);
  };

  const loadProfileFile = async (target: string) => {
    if (target === "core") {
      const res = await fetch("/api/profile");
      const data = (await res.json()) as { content: string };
      setFileContent(data.content);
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
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: fileContent }),
      });
      if (!res.ok) return;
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

  return (
    <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-2">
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

      <div className="liquid-surface flex h-[calc(100vh-11rem)] flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            <ScrambleText text={L.profileEditorTitle} />
          </h2>
          <div className="flex items-center gap-2">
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

        {isCoreLockedByOnboarding && (
          <div className="border-b border-[#D98A2B]/30 bg-[#D98A2B]/10 px-5 py-2 text-[11px] text-[#A86619] dark:text-[#E8A756]">
            {language === "vi"
              ? "Đang tạo hồ sơ gu gốc ở nền — nút Lưu tạm khóa để tránh bị ghi đè khi hoàn tất."
              : "Taste DNA setup is running in the background — Save is paused to prevent overwriting."}
          </div>
        )}

        <textarea
          value={fileContent}
          onChange={(e) => setFileContent(e.target.value)}
          className="flex-1 resize-none bg-transparent p-5 font-mono text-xs leading-relaxed text-[var(--text-primary)] focus:outline-none"
        />
      </div>
    </div>
  );
}
