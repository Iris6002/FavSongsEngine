import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Disc3,
  ExternalLink,
  KeyRound,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { Language } from "../types";

export const GUIDE_STORAGE_KEY = "favsongs_guide_hide_v2";

interface WelcomeGuideModalProps {
  open: boolean;
  language: Language;
  onClose: () => void;
  onOpenSettings?: () => void;
}

export function WelcomeGuideModal({
  open,
  language,
  onClose,
  onOpenSettings,
}: WelcomeGuideModalProps) {
  const [step, setStep] = useState(0);
  const isVi = language === "vi";

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const dontShowAgain = () => {
    try {
      localStorage.setItem(GUIDE_STORAGE_KEY, "1");
    } catch {
      // ignore
    }
    onClose();
  };

  const slides = [
    {
      icon: KeyRound,
      color: "#E05A47",
      shortLabel: isVi ? "1. API Key" : "1. API Key",
      title: isVi ? "Bắt đầu trong 1 phút" : "Get started in 1 minute",
      lead: isVi
        ? "FavSongsEngine nghe trực tiếp âm thanh thật từ YouTube để hiểu gu của bạn — không đoán mò theo tên bài."
        : "FavSongsEngine listens to real YouTube audio to learn your taste — never guessing from titles.",
      points: isVi
        ? [
            "Lấy Gemini API Key miễn phí tại Google AI Studio rồi dán vào mục Cài đặt.",
            "Hệ thống tự chọn model tối ưu cho từng tác vụ và tự đổi model dự phòng khi quá tải.",
            "Khi chấm tròn góc dưới trái chuyển xanh (Sẵn sàng), bạn có thể bắt đầu ngay.",
          ]
        : [
            "Get a free Gemini API Key from Google AI Studio and paste it in Settings.",
            "Models are routed automatically per task with built-in failover.",
            "Once the bottom-left status dot turns green (Ready), you are good to go.",
          ],
      exampleLabel: isVi ? "Lấy khóa miễn phí" : "Get free key",
      actionUrl: `https://aistudio.google.com/apikey?hl=${isVi ? "vi" : "en"}`,
      actionText: "aistudio.google.com/apikey",
    },
    {
      icon: Sparkles,
      color: "#D98A2B",
      shortLabel: isVi ? "2. Thiết lập gu" : "2. Taste DNA",
      title: isVi ? "Thiết lập gu thật chính xác" : "Build an accurate taste profile",
      lead: isVi
        ? "Ở mục Thiết lập gu, dán 3–5 bài bạn thích và 1–2 bài bạn ghét. Viết kèm điểm và cảm nhận ngắn ngay sau mỗi link để AI hiểu sâu hơn."
        : "In Setup Taste, paste 3–5 tracks you love and 1–2 you skip. Add a short score & note right after each link so AI learns faster.",
      points: isVi
        ? [
            "Có thể ghi chú trực tiếp cùng dòng với link YouTube — app tự tách link thông minh.",
            "Trong lúc AI đang nghe và tạo hồ sơ, bạn có thể chuyển sang tab khác mà không bị gián đoạn.",
          ]
        : [
            "Write notes right next to each YouTube URL — links are extracted automatically.",
            "You can switch tabs freely while AI listens and builds your profile in the background.",
          ],
      exampleLabel: isVi ? "Cách nhập mẫu hiệu quả" : "Effective input example",
      examples: isVi
        ? [
            "https://youtu.be/... (9 điểm, vocal mỏng sáng, cuốn ngay 10 giây đầu)",
            "https://youtu.be/... (2 điểm, beat công nghiệp gắt, drop nghe chán)",
          ]
        : [
            "https://youtu.be/... (9/10, airy vocal, hooks within first 10 seconds)",
            "https://youtu.be/... (2/10, harsh generic beat, flat drop)",
          ],
    },
    {
      icon: Compass,
      color: "#3B6FD4",
      shortLabel: isVi ? "3. Prompt" : "3. Prompts",
      title: isVi ? "Tạo Playlist & Viết Prompt tìm nhạc" : "Playlists & Effective Prompts",
      lead: isVi
        ? "Bấm dấu + ở mục Playlist để tạo từng không gian nghe riêng (mỗi Playlist có màu và gu lọc riêng)."
        : "Click + in Playlists to create dedicated taste spaces, each with its own accent color and filter rules.",
      points: isVi
        ? [
            "Công thức prompt hiệu quả: [Không khí / thể loại] + [Đặc điểm vocal & beat] + [Điều cần tránh].",
            "Bật Chế độ Khám phá nếu muốn AI mở rộng sang nghệ sĩ hoặc nhánh nhạc mới nhưng vẫn giữ bộ lọc gốc.",
          ]
        : [
            "Prompt formula: [Mood / genre] + [Vocal & beat texture] + [What to avoid].",
            "Toggle Explore mode to branch into fresh artists while keeping your core filter.",
          ],
      exampleLabel: isVi ? "Ví dụ Prompt tìm nhạc chuẩn" : "Prompt examples",
      examples: isVi
        ? [
            "Nhạc Việt UK Garage nhẹ, vocal nữ trong, vào nhịp nhanh trong 10s đầu, tránh rap gắt.",
            "Electronic chill nghe đêm muộn, giai điệu mượt, không dập kick quá nặng.",
          ]
        : [
            "Soft UK Garage with airy vocals, early hook in first 10s, avoid harsh rap.",
            "Late-night melodic electronic, smooth flow, no heavy club kick.",
          ],
    },
    {
      icon: Disc3,
      color: "#4E8B6E",
      shortLabel: isVi ? "4. Nuôi gu" : "4. Train AI",
      title: isVi ? "Nuôi gu thông minh & Vinyl Widget" : "Train Your Taste & Vinyl Widget",
      lead: isVi
        ? "Mỗi lần bạn chấm điểm thật, AI sẽ tự cập nhật lại hồ sơ gu để các đợt tìm nhạc sau ngày càng chính xác."
        : "Every honest rating refines your taste profile so future recommendations get sharper.",
      points: isVi
        ? [
            "Bấm trực tiếp vào các mốc thời gian (0:15, 0:45...) trên thẻ bài để nghe đúng đoạn AI nhận xét.",
            "Chấm điểm 1–10 kèm 1 dòng ghi chú ngắn (VD: 'drop 0:45 rất cuốn' hoặc 'vocal hơi gắt').",
            "Bấm biểu tượng đĩa than ở góc dưới trái để bật/tắt Vinyl Widget nổi gọn trên màn hình.",
          ]
        : [
            "Click any timestamp chip (0:15, 0:45...) on a track card to jump straight to that moment.",
            "Rate 1–10 with a quick note (e.g. 'clean 0:45 drop' or 'vocal too sharp') to teach AI.",
            "Click the vinyl icon at the bottom-left to toggle the floating Vinyl Widget.",
          ],
    },
  ];

  const current = slides[step];
  const Icon = current.icon;
  const isLast = step === slides.length - 1;

  return (
    <div
      className="animate-backdrop-fade fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-pop w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: current.color }}
            >
              <Icon className="h-4 w-4" />
            </div>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {step + 1} / {slides.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Clickable quick-jump step tabs */}
        <div className="mb-5 grid grid-cols-4 gap-1.5">
          {slides.map((s, idx) => {
            const active = idx === step;
            const passed = idx <= step;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setStep(idx)}
                className="group flex flex-col items-start gap-1 text-left"
              >
                <span
                  className="h-1 w-full rounded-full transition-all duration-300"
                  style={{
                    backgroundColor: passed ? s.color : "var(--border-subtle)",
                  }}
                />
                <span
                  className={`truncate text-[10px] font-medium transition ${
                    active
                      ? "text-[var(--text-primary)]"
                      : "text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]"
                  }`}
                >
                  {s.shortLabel}
                </span>
              </button>
            );
          })}
        </div>

        <div key={step} className="animate-view-enter space-y-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              {current.title}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              {current.lead}
            </p>
          </div>

          <ul className="space-y-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            {current.points.map((pt, i) => (
              <li key={i} className="flex items-start gap-2">
                <span
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: current.color }}
                />
                <span>{pt}</span>
              </li>
            ))}
          </ul>

          {current.actionUrl && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={current.actionUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[var(--accent)]" />
                {current.actionText}
              </a>
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                  className="btn-tactile rounded-xl bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-medium text-[var(--accent)] hover:opacity-85"
                >
                  {isVi ? "Mở Cài đặt ngay" : "Open Settings"}
                </button>
              )}
            </div>
          )}

          {current.examples && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-3.5">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {current.exampleLabel}
              </div>
              <div className="space-y-1.5 font-mono text-[11px] leading-relaxed text-[var(--text-primary)]">
                {current.examples.map((ex, i) => (
                  <div key={i} className="rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5">
                    {ex}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={dontShowAgain}
              className="btn-tactile rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              {isVi ? "Không hiện lại" : "Don't show again"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              {isVi ? "Đóng" : "Close"}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="btn-tactile inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {isVi ? "Trước" : "Back"}
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={onClose}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
              >
                <Check className="h-3.5 w-3.5" />
                {isVi ? "Bắt đầu ngay" : "Start now"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStep((s) => s + 1)}
                className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
              >
                {isVi ? "Tiếp theo" : "Next"}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
