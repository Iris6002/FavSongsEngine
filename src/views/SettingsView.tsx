import {
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
  HardDrive,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { ScrambleText } from "../components/ScrambleText";
import { SegmentedControl } from "../components/SegmentedControl";
import { t } from "../i18n";
import type { ConfigView, CookiesBrowser, Language, SystemStatus, ThemeMode } from "../types";

interface SettingsViewProps {
  language: Language;
  theme: ThemeMode;
  onChangeLanguage: (lang: Language) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  status: SystemStatus | null;
  onUpdated: () => void;
}

export function SettingsView({
  language,
  theme,
  onChangeLanguage,
  onChangeTheme,
  status,
  onUpdated,
}: SettingsViewProps) {
  const L = t(language);
  const [config, setConfig] = useState<ConfigView | null>(null);
  const [geminiKey, setGeminiKey] = useState("");
  const [provider, setProvider] = useState<"gemini" | "openai_compat">("gemini");
  const [cookiesBrowser, setCookiesBrowser] = useState<CookiesBrowser>("");
  const [baseUrl, setBaseUrl] = useState("");
  const [compatModel, setCompatModel] = useState("");
  const [compatKey, setCompatKey] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/config");
      const data = (await res.json()) as ConfigView;
      setConfig(data);
      setProvider(data.provider);
      setCookiesBrowser(data.ytDlpCookiesBrowser || "");
      setBaseUrl(data.openaiCompat.baseUrl);
      setCompatModel(data.openaiCompat.model);
    })();
  }, []);

  const handleSave = async () => {
    await fetch("/api/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider,
        ...(geminiKey.trim() ? { geminiApiKey: geminiKey.trim() } : {}),
        ytDlpCookiesBrowser: cookiesBrowser,
        openaiCompat: {
          baseUrl,
          model: compatModel,
          ...(compatKey.trim() ? { apiKey: compatKey.trim() } : {}),
        },
      }),
    });
    setGeminiKey("");
    setCompatKey("");
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    onUpdated();
  };

  const handleChangeCookiesBrowser = async (browser: CookiesBrowser) => {
    setCookiesBrowser(browser);
    await fetch("/api/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ytDlpCookiesBrowser: browser }),
    });
  };

  const handleClearCache = async () => {
    await fetch("/api/cache/clear", { method: "POST" });
    onUpdated();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
        <ScrambleText text={L.settingsTitle} />
      </h1>

      <div className="liquid-surface grid gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:grid-cols-2">
        <div>
          <div className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
            <ScrambleText text={L.themeLabel} />
          </div>
          <SegmentedControl
            value={theme}
            onChange={onChangeTheme}
            options={[
              { value: "light", label: <ScrambleText text={L.themeLight} /> },
              { value: "dark", label: <ScrambleText text={L.themeDark} /> },
            ]}
          />
        </div>

        <div>
          <div className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
            <ScrambleText text={L.languageLabel} />
          </div>
          <SegmentedControl
            value={language}
            onChange={onChangeLanguage}
            options={[
              { value: "vi", label: "Tiếng Việt" },
              { value: "en", label: "English" },
            ]}
          />
        </div>
      </div>

      <div className="liquid-surface space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div>
          <label className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
            {L.providerLabel}
          </label>
          <div className="grid gap-3 md:grid-cols-2">
            <button
              onClick={() => setProvider("gemini")}
              className={`rounded-xl border p-3 text-left text-xs transition ${
                provider === "gemini"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-secondary)]"
              }`}
            >
              <div className="font-semibold">{L.geminiLabel}</div>
              <div className="mt-0.5 text-[var(--text-muted)]">
                <ScrambleText text={L.geminiSub} />
              </div>
            </button>

            <button
              onClick={() => setProvider("openai_compat")}
              className={`rounded-xl border p-3 text-left text-xs transition ${
                provider === "openai_compat"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-secondary)]"
              }`}
            >
              <div className="font-semibold">{L.openaiCompatLabel}</div>
              <div className="mt-0.5 text-[var(--text-muted)]">
                <ScrambleText text={L.openaiCompatSub} />
              </div>
            </button>
          </div>
        </div>

        {provider === "gemini" ? (
          <div className="space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                {L.geminiKeyLabel}{" "}
                {config?.hasGeminiKey && (
                  <span className="ml-2 font-mono text-[#4E8B6E]">({config.geminiKeyMasked})</span>
                )}
              </label>
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-3.5 text-xs">
              <div className="mb-2 flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                <ScrambleText
                  text={
                    language === "vi"
                      ? "Tự động điều phối & dự phòng Model"
                      : "Automatic Model Routing & Failover"
                  }
                />
              </div>
              <div className="space-y-1.5 text-[11px] text-[var(--text-secondary)]">
                <div className="flex items-center justify-between gap-2">
                  <span>
                    <ScrambleText text={language === "vi" ? "Phân tích âm thanh" : "Audio analysis"} />
                  </span>
                  <span className="font-mono text-[var(--text-primary)]">
                    3.8-flash → 3.7 → 3.6 → 3.5
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>
                    <ScrambleText text={language === "vi" ? "Tư vấn & tinh chỉnh gu" : "Taste coaching"} />
                  </span>
                  <span className="font-mono text-[var(--text-primary)]">
                    3.8-flash → 3.7 → 3.5
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>
                    <ScrambleText text={language === "vi" ? "Tìm kiếm & học nhanh" : "Search & learning"} />
                  </span>
                  <span className="font-mono text-[var(--text-primary)]">
                    3.5-flash-lite → 3.1-lite → 3.5
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-xl border border-[#D98A2B]/30 bg-[#D98A2B]/10 p-3 text-xs text-[#A86619] dark:text-[#E5A454]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <ScrambleText text={L.openaiCompatSub} />
            </div>
            <input
              type="text"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="Base URL"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none"
            />
            <input
              type="text"
              value={compatModel}
              onChange={(e) => setCompatModel(e.target.value)}
              placeholder="Model"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none"
            />
            <input
              type="password"
              value={compatKey}
              onChange={(e) => setCompatKey(e.target.value)}
              placeholder="API Key"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none"
            />
          </div>
        )}

        <button
          onClick={handleSave}
          className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
        >
          <Save className="h-4 w-4" />
          <ScrambleText text={saved ? L.savedToast : L.saveSettingsBtn} />
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="liquid-surface rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            <ScrambleText text={L.toolsStatusTitle} />
          </h3>
          <div className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">yt-dlp</span>
              <span className={status?.ytDlp.available ? "text-[#4E8B6E]" : "text-[#D94848]"}>
                {status?.ytDlp.available ? `OK (${status.ytDlp.version})` : "Missing"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">ffmpeg</span>
              <span className={status?.ffmpeg.available ? "text-[#4E8B6E]" : "text-[#D94848]"}>
                {status?.ffmpeg.available ? "OK" : "Missing"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
              <span className="text-[var(--text-muted)]">YouTube Cookies</span>
              <select
                value={cookiesBrowser}
                onChange={(e) => void handleChangeCookiesBrowser(e.target.value as CookiesBrowser)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
              >
                <option value="">{language === "vi" ? "Không dùng" : "None"}</option>
                <option value="chrome">Chrome</option>
                <option value="safari">Safari</option>
                <option value="arc">Arc</option>
                <option value="brave">Brave</option>
                <option value="edge">Edge</option>
                <option value="firefox">Firefox</option>
              </select>
            </div>
          </div>
        </div>

        <div className="liquid-surface rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <HardDrive className="h-4 w-4 text-[var(--text-muted)]" />
              <ScrambleText text={L.cacheTitle} />
            </div>
            <button
              onClick={handleClearCache}
              className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-[#D98A2B]/35 bg-[#D98A2B]/12 px-2.5 py-1 text-xs font-medium text-[#A86619] hover:bg-[#D98A2B]/20 dark:text-[#E8A756]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <ScrambleText text={L.clearCacheBtn} />
            </button>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#4E8B6E]" />
              <span>
                {status?.cacheStats.fileCount ?? 0} MP3 ·{" "}
                {((status?.cacheStats.totalBytes ?? 0) / (1024 * 1024)).toFixed(1)} MB
              </span>
            </div>
            {window.favSongsDesktop?.isDesktop && (
              <button
                onClick={() => window.favSongsDesktop?.openUserDataFolder()}
                className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-[#C99B1D]/40 bg-[#E5B82A]/14 px-2.5 py-1 text-xs font-medium text-[#9A7209] hover:bg-[#E5B82A]/24 dark:text-[#F0C84B]"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                user-data
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
