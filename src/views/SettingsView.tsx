import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  HardDrive,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { ActivityPulseIcon, DownloadPulseIcon, RefreshSpinIcon } from "../components/AnimatedIcons";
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
  const [historyCleared, setHistoryCleared] = useState(false);
  const [hoverReset, setHoverReset] = useState(false);
  const [hoverClearHistory, setHoverClearHistory] = useState(false);
  const [hoverUsage, setHoverUsage] = useState(false);
  const [hoverRecheck, setHoverRecheck] = useState(false);
  const [recheckingTools, setRecheckingTools] = useState(false);
  const [hoverInstallTools, setHoverInstallTools] = useState(false);
  const [installingTools, setInstallingTools] = useState(false);
  const [toolsMessage, setToolsMessage] = useState("");
  const [clearingCache, setClearingCache] = useState(false);
  const [clearingHistory, setClearingHistory] = useState(false);
  const [maintenanceError, setMaintenanceError] = useState("");

  const hasActiveJob = Boolean(status?.activeJob);
  const maintenanceLocked = hasActiveJob || Boolean(status?.toolsInstalling) || installingTools;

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

  const handleRecheckTools = async () => {
    if (recheckingTools) return;
    setRecheckingTools(true);
    try {
      await fetch("/api/system/status?refresh=1");
      await Promise.resolve(onUpdated());
    } finally {
      setTimeout(() => setRecheckingTools(false), 300);
    }
  };

  const handleInstallOrUpdateTools = async () => {
    if (installingTools || status?.toolsInstalling) return;
    setInstallingTools(true);
    setToolsMessage("");
    try {
      const missingAny = !status?.ytDlp.available || !status?.ffmpeg.available;
      const res = await fetch("/api/system/tools/install", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          forceUpdateYtDlp: true,
          forceUpdateFfmpeg: !status?.ffmpeg.available,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        installed?: string[];
        errors?: string[];
        error?: string;
      };
      await Promise.resolve(onUpdated());
      if (data.ok) {
        setToolsMessage(
          language === "vi"
            ? missingAny
              ? "Đã tự động cài đặt công cụ thành công!"
              : "Đã cập nhật yt-dlp lên bản mới nhất!"
            : missingAny
            ? "Audio tools installed automatically!"
            : "Updated yt-dlp to the latest version!"
        );
      } else {
        setToolsMessage(
          data.error ||
            data.errors?.[0] ||
            (language === "vi"
              ? "Không thể tải tự động. Kiểm tra kết nối mạng rồi thử lại."
              : "Auto-install failed. Check your network and try again.")
        );
      }
    } catch (err) {
      setToolsMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setInstallingTools(false);
    }
  };

  const formatToolSource = (source?: "managed" | "bundled" | "system") => {
    if (source === "bundled") return language === "vi" ? "Tích hợp sẵn" : "Built-in";
    if (source === "managed") return language === "vi" ? "Tự cập nhật" : "Managed";
    if (source === "system") return language === "vi" ? "Hệ thống" : "System";
    return "";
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
    if (clearingCache || maintenanceLocked) return;
    setClearingCache(true);
    setMaintenanceError("");
    try {
      const res = await fetch("/api/cache/clear", { method: "POST" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setMaintenanceError(
          data.error ||
            (language === "vi"
              ? "Đang có tiến trình hoạt động, vui lòng đợi xong rồi dọn cache."
              : "A task is running; please wait before clearing cache.")
        );
        return;
      }
      onUpdated();
    } finally {
      setClearingCache(false);
    }
  };

  const handleResetUsage = async () => {
    await fetch("/api/usage/reset", { method: "POST" });
    onUpdated();
  };

  const handleClearHistory = async () => {
    if (clearingHistory || maintenanceLocked) return;
    setClearingHistory(true);
    setMaintenanceError("");
    try {
      const res = await fetch("/api/history/clear", { method: "POST" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setMaintenanceError(
          data.error ||
            (language === "vi"
              ? "Đang có tiến trình hoạt động, vui lòng đợi xong rồi xóa lịch sử."
              : "A task is running; please wait before clearing history.")
        );
        return;
      }
      setHistoryCleared(true);
      setTimeout(() => setHistoryCleared(false), 2200);
      onUpdated();
    } finally {
      setClearingHistory(false);
    }
  };

  const usage = status?.usage;
  const formatTokens = (n: number) =>
    n >= 1_000_000
      ? `${(n / 1_000_000).toFixed(2)}M`
      : n >= 1000
      ? `${(n / 1000).toFixed(1)}k`
      : String(n);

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

      <div
        data-tour="settings-api-card"
        className="liquid-surface space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
      >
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
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {L.geminiKeyLabel}{" "}
                  {config?.hasGeminiKey && (
                    <span className="ml-2 font-mono text-[#4E8B6E]">({config.geminiKeyMasked})</span>
                  )}
                </label>
                <a
                  data-tour="settings-api-btn"
                  href={`https://aistudio.google.com/apikey?hl=${language}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] hover:opacity-90"
                >
                  <ExternalLink className="h-3 w-3" />
                  {language === "vi" ? "Lấy API Key miễn phí" : "Get free API Key"}
                </a>
              </div>
              <input
                data-tour="settings-api-input"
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
          data-tour="settings-save-btn"
          onClick={handleSave}
          className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
        >
          <Save className="h-4 w-4" />
          <ScrambleText text={saved ? L.savedToast : L.saveSettingsBtn} />
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div
          data-tour="settings-tools-card"
          className="liquid-surface rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              <ScrambleText text={L.toolsStatusTitle} />
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => void handleInstallOrUpdateTools()}
                disabled={maintenanceLocked}
                onMouseEnter={() => setHoverInstallTools(true)}
                onMouseLeave={() => setHoverInstallTools(false)}
                title={
                  hasActiveJob
                    ? language === "vi"
                      ? "Tạm khóa khi đang có tiến trình AI chạy"
                      : "Locked while an AI task is running"
                    : undefined
                }
                className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <DownloadPulseIcon
                  hovered={hoverInstallTools || installingTools || Boolean(status?.toolsInstalling)}
                  className="h-3 w-3"
                />
                <span>
                  {installingTools || status?.toolsInstalling
                    ? language === "vi"
                      ? "Đang tải..."
                      : "Installing..."
                    : !status?.ytDlp.available || !status?.ffmpeg.available
                    ? language === "vi"
                      ? "Tự cài đặt"
                      : "Auto-install"
                    : language === "vi"
                    ? "Cập nhật yt-dlp"
                    : "Update yt-dlp"}
                </span>
              </button>
              <button
                onClick={() => void handleRecheckTools()}
                disabled={recheckingTools}
                onMouseEnter={() => setHoverRecheck(true)}
                onMouseLeave={() => setHoverRecheck(false)}
                className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)] disabled:opacity-60"
              >
                <RefreshSpinIcon
                  hovered={hoverRecheck || recheckingTools}
                  className="h-3 w-3"
                />
                <span>{language === "vi" ? "Kiểm tra lại" : "Recheck"}</span>
              </button>
            </div>
          </div>
          <div className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-muted)]">yt-dlp</span>
              <span
                className={
                  status === null
                    ? "text-[var(--text-muted)]"
                    : status.ytDlp.available
                    ? "text-[#4E8B6E]"
                    : "text-[#D94848]"
                }
              >
                {status === null
                  ? language === "vi"
                    ? "Đang kiểm tra..."
                    : "Checking..."
                  : status.ytDlp.available
                  ? `OK (${status.ytDlp.version}${
                      status.ytDlp.source ? ` · ${formatToolSource(status.ytDlp.source)}` : ""
                    })`
                  : status.toolsInstalling
                  ? language === "vi"
                    ? "Đang tự động cài..."
                    : "Installing..."
                  : "Missing"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-muted)]">ffmpeg</span>
              <span
                className={
                  status === null
                    ? "text-[var(--text-muted)]"
                    : status.ffmpeg.available
                    ? "text-[#4E8B6E]"
                    : "text-[#D94848]"
                }
              >
                {status === null
                  ? language === "vi"
                    ? "Đang kiểm tra..."
                    : "Checking..."
                  : status.ffmpeg.available
                  ? `OK${status.ffmpeg.source ? ` (${formatToolSource(status.ffmpeg.source)})` : ""}`
                  : status.toolsInstalling
                  ? language === "vi"
                    ? "Đang tự động cài..."
                    : "Installing..."
                  : "Missing"}
              </span>
            </div>
            {(toolsMessage || status?.toolsInstallError) && (
              <p className="rounded-lg bg-[var(--bg-muted)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)]">
                {toolsMessage || status?.toolsInstallError}
              </p>
            )}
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
              disabled={clearingCache || maintenanceLocked}
              className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-[#D98A2B]/35 bg-[#D98A2B]/12 px-2.5 py-1 text-xs font-medium text-[#A86619] hover:bg-[#D98A2B]/20 disabled:cursor-not-allowed disabled:opacity-50 dark:text-[#E8A756]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <ScrambleText text={L.clearCacheBtn} />
            </button>
          </div>
          {maintenanceLocked && hasActiveJob && (
            <p className="mt-2 rounded-lg bg-[#D98A2B]/10 px-2.5 py-1.5 text-[11px] text-[#A86619] dark:text-[#E8A756]">
              {language === "vi"
                ? "Đang có tiến trình AI chạy — tạm khóa cập nhật công cụ và xóa dữ liệu để tránh xung đột."
                : "An AI job is running — maintenance actions are temporarily locked to prevent conflicts."}
            </p>
          )}
          {maintenanceError && (
            <p className="mt-2 rounded-lg bg-[#D94848]/10 px-2.5 py-1.5 text-[11px] text-[#D94848]">
              {maintenanceError}
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#4E8B6E]" />
              <span>
                {status?.cacheStats.fileCount ?? 0} MP3 ·{" "}
                {((status?.cacheStats.totalBytes ?? 0) / (1024 * 1024)).toFixed(1)} MB
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => void handleClearHistory()}
                disabled={clearingHistory || maintenanceLocked}
                onMouseEnter={() => setHoverClearHistory(true)}
                onMouseLeave={() => setHoverClearHistory(false)}
                className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshSpinIcon hovered={hoverClearHistory} className="h-3 w-3" />
                {historyCleared
                  ? language === "vi"
                    ? "Đã xóa lịch sử!"
                    : "History cleared!"
                  : language === "vi"
                  ? "Đặt lại lịch sử lọc"
                  : "Reset filter history"}
              </button>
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

      {status?.apiConfigured && usage && (
        <div
          onMouseEnter={() => setHoverUsage(true)}
          onMouseLeave={() => setHoverUsage(false)}
          className="liquid-surface space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <ActivityPulseIcon hovered={hoverUsage} className="h-4 w-4 text-[#4E8B6E]" />
              <ScrambleText
                text={
                  language === "vi"
                    ? `Thống kê sử dụng API hôm nay (${usage.date})`
                    : `Today's API Usage (${usage.date})`
                }
              />
            </div>

            <div className="flex items-center gap-2">
              {status.provider === "gemini" && (
                <a
                  href={`https://aistudio.google.com/usage?hl=${language}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ExternalLink className="h-3 w-3" />
                  AI Studio Quota
                </a>
              )}
              <button
                onClick={() => void handleResetUsage()}
                onMouseEnter={() => setHoverReset(true)}
                onMouseLeave={() => setHoverReset(false)}
                className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <RefreshSpinIcon hovered={hoverReset} className="h-3 w-3" />
                {language === "vi" ? "Đặt lại" : "Reset"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-3">
              <div className="text-[11px] text-[var(--text-muted)]">
                {language === "vi" ? "Requests hôm nay" : "Requests today"}
              </div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                {usage.requestsToday}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-3">
              <div className="text-[11px] text-[var(--text-muted)]">
                {language === "vi" ? "Tokens hôm nay" : "Tokens today"}
              </div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                {formatTokens(usage.totalTokensToday)}
              </div>
              <div className="text-[10px] tabular-nums text-[var(--text-muted)]">
                In {formatTokens(usage.promptTokensToday)} · Out {formatTokens(usage.outputTokensToday)}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-3">
              <div className="text-[11px] text-[var(--text-muted)]">
                {language === "vi" ? "RPM (1 phút qua)" : "RPM (last 1m)"}
              </div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                {usage.requestsLastMinute}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-3">
              <div className="text-[11px] text-[var(--text-muted)]">
                {language === "vi" ? "Audio tiết kiệm" : "Audio trimmed"}
              </div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-[#4E8B6E]">
                {usage.audioSecondsSavedToday >= 60
                  ? `${Math.floor(usage.audioSecondsSavedToday / 60)}m ${usage.audioSecondsSavedToday % 60}s`
                  : `${usage.audioSecondsSavedToday}s`}
              </div>
            </div>
          </div>

          {usage.cooldownModels.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-[#D98A2B]/35 bg-[#D98A2B]/12 px-3 py-2 text-xs text-[#A86619] dark:text-[#E8A756]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                {language === "vi" ? "Model đang tạm nghỉ (cooldown): " : "Models in cooldown: "}
                <span className="font-mono">
                  {usage.cooldownModels.map((c) => `${c.model} (${c.retryAfterSec}s)`).join(", ")}
                </span>
              </div>
            </div>
          )}

          {Object.keys(usage.byModel).length > 0 && (
            <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-secondary)]">
              <div className="font-medium text-[var(--text-primary)]">
                {language === "vi" ? "Chi tiết theo model" : "Per-model breakdown"}
              </div>
              {Object.entries(usage.byModel).map(([model, entry]) => (
                <div key={model} className="flex items-center justify-between gap-2 font-mono">
                  <span className="truncate text-[var(--text-secondary)]">{model}</span>
                  <span className="shrink-0 tabular-nums text-[var(--text-primary)]">
                    {entry.requests} req · {formatTokens(entry.totalTokens)} tok
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="text-[11px] text-[var(--text-muted)]">
            {language === "vi"
              ? "Hệ thống tự động nén stereo 64kbps sắc nét & cắt gọn đoạn đại diện cho bài dài để giảm ~60% token audio."
              : "Audio is automatically encoded at 64kbps stereo and highlight-sliced on long tracks to save ~60% tokens."}
          </div>
        </div>
      )}
    </div>
  );
}
