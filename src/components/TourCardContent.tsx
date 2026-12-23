import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Lightbulb,
  X,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import type { Language } from "../types";
import type { TourStepMeta } from "../lib/tourSteps";

interface TourCardContentProps {
  step: number;
  steps: TourStepMeta[];
  language: Language;
  dontShowAgain: boolean;
  onToggleDontShow: (checked: boolean) => void;
  onPrev: () => void;
  onNext: () => void;
  onJump: (index: number) => void;
  onClose: () => void;
  className?: string;
}

interface PhotoSlide {
  badge: string;
  labelVi: string;
  labelEn: string;
  captionVi: string;
  captionEn: string;
  imgSrc: string;
  viewBox: string;
  renderOverlay: () => ReactNode;
}

function ApiKeyPhotoGuide({ isVi }: { isVi: boolean }) {
  const [slideIdx, setSlideIdx] = useState(0);

  const slides: PhotoSlide[] = [
    {
      badge: "1",
      labelVi: "Create API key",
      labelEn: "Create API key",
      captionVi: "① Sau khi đăng nhập Gmail, bấm nút «Create API key» ở góc trên bên phải.",
      captionEn: "① After signing in with Gmail, click «Create API key» at top-right.",
      imgSrc: "/guide/aistudio-keys.png",
      viewBox: "0 0 796 304",
      renderOverlay: () => (
        <>
          <rect
            x="644"
            y="19"
            width="131"
            height="40"
            rx="10"
            fill="rgba(224, 90, 71, 0.14)"
            stroke="#E05A47"
            strokeWidth="4.5"
          />
          <circle cx="644" cy="19" r="15" fill="#E05A47" stroke="#ffffff" strokeWidth="2.5" />
          <text
            x="644"
            y="24"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="16"
            fontWeight="700"
            fontFamily="system-ui, sans-serif"
          >
            1
          </text>
          <path
            d="M 595 75 Q 625 65 648 56"
            fill="none"
            stroke="#E05A47"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <polygon points="651,55 638,53 643,64" fill="#E05A47" />
        </>
      ),
    },
    {
      badge: "2",
      labelVi: "Chọn dự án",
      labelEn: "Pick project",
      captionVi: "② Chọn «Default Gemini Project» (nếu trống, bấm «+ Create project» để tạo mới).",
      captionEn: "② Pick «Default Gemini Project» (or click «+ Create project» if empty).",
      imgSrc: "/guide/aistudio-dropdown.png",
      viewBox: "0 0 448 332",
      renderOverlay: () => (
        <>
          <rect
            x="38"
            y="209"
            width="373"
            height="36"
            rx="8"
            fill="rgba(217, 138, 43, 0.08)"
            stroke="#D98A2B"
            strokeWidth="2.5"
            strokeDasharray="6 4"
          />
          <rect
            x="38"
            y="246"
            width="373"
            height="36"
            rx="8"
            fill="rgba(224, 90, 71, 0.14)"
            stroke="#E05A47"
            strokeWidth="4"
          />
          <circle cx="38" cy="264" r="13" fill="#E05A47" stroke="#ffffff" strokeWidth="2.5" />
          <text
            x="38"
            y="269"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="14"
            fontWeight="700"
            fontFamily="system-ui, sans-serif"
          >
            2
          </text>
        </>
      ),
    },
    {
      badge: "3",
      labelVi: "Create key",
      labelEn: "Create key",
      captionVi: "③ Bấm nút «Create key» ở góc dưới bên phải hộp thoại để tạo chìa khóa miễn phí.",
      captionEn: "③ Click «Create key» at the bottom-right of the dialog.",
      imgSrc: "/guide/aistudio-dialog.png",
      viewBox: "0 0 448 256",
      renderOverlay: () => (
        <>
          <rect
            x="326"
            y="186"
            width="91"
            height="38"
            rx="10"
            fill="rgba(224, 90, 71, 0.14)"
            stroke="#E05A47"
            strokeWidth="4"
          />
          <circle cx="326" cy="186" r="13" fill="#E05A47" stroke="#ffffff" strokeWidth="2.5" />
          <text
            x="326"
            y="191"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="14"
            fontWeight="700"
            fontFamily="system-ui, sans-serif"
          >
            3
          </text>
        </>
      ),
    },
    {
      badge: "4",
      labelVi: "Bấm Copy",
      labelEn: "Click Copy",
      captionVi: "④ Bấm biểu tượng Copy (2 ô vuông) cạnh khóa vừa tạo rồi quay lại app để dán!",
      captionEn: "④ Click the Copy icon (two squares) next to your key, then return to paste!",
      imgSrc: "/guide/aistudio-keys.png",
      viewBox: "0 0 796 304",
      renderOverlay: () => (
        <>
          <circle
            cx="615"
            cy="191"
            r="24"
            fill="rgba(224, 90, 71, 0.16)"
            stroke="#E05A47"
            strokeWidth="4.5"
          />
          <circle cx="642" cy="164" r="15" fill="#E05A47" stroke="#ffffff" strokeWidth="2.5" />
          <text
            x="642"
            y="169"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="16"
            fontWeight="700"
            fontFamily="system-ui, sans-serif"
          >
            4
          </text>
          <path
            d="M 555 245 Q 582 232 598 214"
            fill="none"
            stroke="#E05A47"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <polygon points="602,210 590,213 599,221" fill="#E05A47" />
        </>
      ),
    },
  ];

  const slide = slides[slideIdx];

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]">
      {/* 4 mini step selector pills */}
      <div className="flex items-center justify-between gap-1 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5">
        <div className="flex items-center gap-1">
          {slides.map((s, idx) => {
            const active = idx === slideIdx;
            return (
              <button
                key={s.badge}
                type="button"
                onClick={() => setSlideIdx(idx)}
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition ${
                  active
                    ? "bg-[#E05A47] text-white shadow-xs"
                    : "bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span className="font-bold">{s.badge}.</span>
                <span>{isVi ? s.labelVi : s.labelEn}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setSlideIdx((i) => (i > 0 ? i - 1 : slides.length - 1))}
            aria-label="Previous screenshot"
            className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setSlideIdx((i) => (i + 1) % slides.length)}
            aria-label="Next screenshot"
            className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Real Google AI Studio screenshot + exact pixel-aligned vector callout */}
      <div className="relative bg-white">
        <img
          src={slide.imgSrc}
          alt={isVi ? slide.captionVi : slide.captionEn}
          className="block w-full object-contain"
          draggable={false}
        />
        <svg
          viewBox={slide.viewBox}
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {slide.renderOverlay()}
        </svg>
      </div>

      {/* Concise 1-line caption for active screenshot */}
      <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-primary)]">
        {isVi ? slide.captionVi : slide.captionEn}
      </div>
    </div>
  );
}

export function TourCardContent({
  step,
  steps,
  language,
  dontShowAgain,
  onToggleDontShow,
  onPrev,
  onNext,
  onJump,
  onClose,
  className = "",
}: TourCardContentProps) {
  const isVi = language === "vi";
  const current = steps[step] || steps[0];
  const Icon = current.icon;
  const isLast = step === steps.length - 1;

  // Group sub-steps (e.g. Step 2.0 & 2.1) into a single progress bar segment with fractional fill
  const groups = useMemo(() => {
    const map = new Map<
      number,
      { groupIndex: number; firstStepIdx: number; shortLabel: string; color: string; count: number }
    >();
    steps.forEach((s, idx) => {
      const existing = map.get(s.groupIndex);
      if (!existing) {
        map.set(s.groupIndex, {
          groupIndex: s.groupIndex,
          firstStepIdx: idx,
          shortLabel: s.shortLabel,
          color: s.color,
          count: 1,
        });
      } else {
        existing.count += 1;
      }
    });
    return Array.from(map.values()).sort((a, b) => a.groupIndex - b.groupIndex);
  }, [steps]);

  const totalGroups = groups.length;
  const subCount = current.subCount ?? 1;
  const subIndex = current.subIndex ?? 0;

  return (
    <div
      className={`w-[410px] max-w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] p-4 text-[var(--text-primary)] ${className}`}
    >
      {/* Header */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-lg text-white shadow-xs"
            style={{ backgroundColor: current.color }}
          >
            <Icon className="h-3.5 w-3.5" />
          </div>
          <span className="text-xs font-semibold text-[var(--text-muted)]">
            {current.groupIndex} / {totalGroups}
          </span>
          {subCount > 1 && (
            <span
              className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
              style={{
                backgroundColor: `${current.color}20`,
                color: current.color,
              }}
            >
              {subIndex + 1}/{subCount}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={isVi ? "Đóng hướng dẫn" : "Close tutorial"}
          className="rounded-lg p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Clickable grouped progress bar (supports fractional fill, e.g. 50% on Step 2.0, 100% on Step 2.1) */}
      <div
        className="mb-3 grid gap-1"
        style={{ gridTemplateColumns: `repeat(${totalGroups}, minmax(0, 1fr))` }}
      >
        {groups.map((g) => {
          const isCurrentGroup = g.groupIndex === current.groupIndex;
          const isCompletedGroup = g.groupIndex < current.groupIndex;
          const fillPct = isCompletedGroup
            ? 100
            : isCurrentGroup
            ? Math.round(((subIndex + 1) / subCount) * 100)
            : 0;

          return (
            <button
              key={g.groupIndex}
              type="button"
              title={g.shortLabel}
              onClick={() => onJump(g.firstStepIdx)}
              className="group flex flex-col items-start py-0.5 text-left"
            >
              <span className="relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                <span
                  className="block h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${fillPct}%`,
                    backgroundColor: g.color,
                    opacity: isCurrentGroup ? 1 : 0.72,
                  }}
                />
              </span>
            </button>
          );
        })}
      </div>

      {/* Step Content */}
      <div key={current.id} className="animate-view-enter space-y-2.5">
        <div>
          <h2 className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">
            {current.title}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            {current.what}
          </p>
        </div>

        {current.visual === "api-key-guide" && <ApiKeyPhotoGuide isVi={isVi} />}

        <ul className="space-y-1 text-xs leading-relaxed text-[var(--text-primary)]">
          {current.steps.map((pt, i) => (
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
          <a
            href={current.actionUrl}
            target="_blank"
            rel="noreferrer"
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
          >
            <ExternalLink className="h-3.5 w-3.5" style={{ color: current.color }} />
            {current.actionText}
          </a>
        )}

        {/* Best practice / pro tip */}
        <div
          className="rounded-xl border px-3 py-2 text-[11px] leading-relaxed"
          style={{
            borderColor: `${current.color}40`,
            backgroundColor: `${current.color}12`,
          }}
        >
          <div
            className="mb-0.5 flex items-center gap-1.5 font-semibold"
            style={{ color: current.color }}
          >
            <Lightbulb className="h-3.5 w-3.5 shrink-0" />
            <span>{isVi ? "Mẹo đạt hiệu năng tốt nhất" : "Pro tip for best results"}</span>
          </div>
          <p className="text-[var(--text-secondary)]">{current.bestTip}</p>
        </div>
      </div>

      {/* Footer: Checkbox + Back / Next */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
        <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[var(--text-secondary)] select-none hover:text-[var(--text-primary)]">
          <input
            type="checkbox"
            checked={dontShowAgain}
            onChange={(e) => onToggleDontShow(e.target.checked)}
            className="h-3.5 w-3.5 cursor-pointer rounded accent-[var(--accent)]"
          />
          <span>{isVi ? "Đã hiểu, không hiển thị lại" : "Got it, don't show again"}</span>
        </label>

        <div className="flex items-center gap-1.5">
          {step > 0 && (
            <button
              type="button"
              onClick={onPrev}
              className="btn-tactile inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {isVi ? "Trước" : "Back"}
            </button>
          )}

          {isLast ? (
            <button
              type="button"
              onClick={onClose}
              className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
            >
              <Check className="h-3.5 w-3.5" />
              {isVi ? "Hoàn tất" : "Done"}
            </button>
          ) : (
            <button
              type="button"
              onClick={onNext}
              className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
            >
              {isVi ? "Tiếp" : "Next"}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
