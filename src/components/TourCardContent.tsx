import { ArrowLeft, ArrowRight, Check, ExternalLink, Lightbulb, X } from "lucide-react";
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

  return (
    <div
      className={`w-[380px] max-w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] p-4 text-[var(--text-primary)] ${className}`}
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
            {step + 1} / {steps.length}
          </span>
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

      {/* Clickable 7-step progress bar */}
      <div className="mb-3 grid grid-cols-7 gap-1">
        {steps.map((s, idx) => {
          const active = idx === step;
          const passed = idx <= step;
          return (
            <button
              key={s.id}
              type="button"
              title={s.shortLabel}
              onClick={() => onJump(idx)}
              className="group flex flex-col items-start py-0.5 text-left"
            >
              <span
                className="h-1 w-full rounded-full transition-all duration-300"
                style={{
                  backgroundColor: passed ? s.color : "var(--border-subtle)",
                  opacity: active ? 1 : passed ? 0.65 : 0.45,
                }}
              />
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
