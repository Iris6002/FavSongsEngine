import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  computeNonOverlappingPosition,
  getTourSteps,
  GUIDE_STORAGE_KEY,
} from "../lib/tourSteps";
import type { Language, SystemStatus, ThemeMode, TourPopoverAction } from "../types";
import type { NavTab } from "./Sidebar";
import { TourCardContent } from "./TourCardContent";

export { GUIDE_STORAGE_KEY };

interface WelcomeGuideModalProps {
  open: boolean;
  language: Language;
  theme: ThemeMode;
  activeTab: NavTab;
  status: SystemStatus | null;
  onNavigateTab: (tab: NavTab) => void;
  onClose: () => void;
}

interface TargetRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const SPOTLIGHT_PAD = 8;

export function WelcomeGuideModal({
  open,
  language,
  theme,
  activeTab,
  status,
  onNavigateTab,
  onClose,
}: WelcomeGuideModalProps) {
  const [step, setStep] = useState(0);
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== "undefined" ? window.innerWidth : 1200,
    h: typeof window !== "undefined" ? window.innerHeight : 800,
  }));
  const [cardSize, setCardSize] = useState({ width: 380, height: 370 });

  const cardRef = useRef<HTMLDivElement | null>(null);
  const initialTabRef = useRef<NavTab>(activeTab);
  const wasOpenRef = useRef(false);

  const tourSteps = getTourSteps(language);
  const current = tourSteps[step] || tourSteps[0];
  const useDesktopPopover = Boolean(window.favSongsDesktop?.updateTourPopover);

  // Track open transitions & initialize state
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      initialTabRef.current = activeTab;
      setStep(0);
      try {
        setDontShowAgain(Boolean(localStorage.getItem(GUIDE_STORAGE_KEY)));
      } catch {
        setDontShowAgain(false);
      }
    }
    wasOpenRef.current = open;
  }, [open, activeTab]);

  // Switch to the step's target tab automatically
  useEffect(() => {
    if (!open) return;
    if (activeTab !== current.tab) {
      onNavigateTab(current.tab);
    }
  }, [open, step, current.tab, activeTab, onNavigateTab]);

  const measureTarget = useCallback(() => {
    if (!open) return;
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    const el = document.querySelector(current.selector);
    if (!el) {
      setTargetRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width > 4 && r.height > 4) {
      setTargetRect({
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
      });
    } else {
      setTargetRect(null);
    }
  }, [open, current.selector]);

  useLayoutEffect(() => {
    if (!open) return;
    const el = document.querySelector(current.selector);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    }
    const raf = requestAnimationFrame(measureTarget);
    const t1 = setTimeout(measureTarget, 120);
    const t2 = setTimeout(measureTarget, 340);

    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);
    const ro = el ? new ResizeObserver(measureTarget) : null;
    if (el && ro) ro.observe(el);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
      ro?.disconnect();
    };
  }, [open, step, activeTab, current.selector, measureTarget]);

  // Measure web fallback card height dynamically
  useLayoutEffect(() => {
    if (!open || useDesktopPopover) return;
    const el = cardRef.current;
    if (!el) return;
    const updateSize = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 10 && r.height > 10) {
        setCardSize({ width: Math.ceil(r.width), height: Math.ceil(r.height) });
      }
    };
    const raf = requestAnimationFrame(updateSize);
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [open, useDesktopPopover, step, language]);

  const handleClose = useCallback(() => {
    if (window.favSongsDesktop?.updateTourPopover) {
      window.favSongsDesktop.updateTourPopover(null);
    }
    if (!status?.apiConfigured) {
      onNavigateTab("settings");
    } else if (!status?.hasCoreDna) {
      onNavigateTab("onboarding");
    } else {
      onNavigateTab(initialTabRef.current);
    }
    onClose();
  }, [status, onNavigateTab, onClose]);

  const toggleDontShow = useCallback((checked: boolean) => {
    setDontShowAgain(checked);
    try {
      if (checked) {
        localStorage.setItem(GUIDE_STORAGE_KEY, "1");
      } else {
        localStorage.removeItem(GUIDE_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }, []);

  // Sync state to Electron floating child window when in desktop mode
  useEffect(() => {
    if (!useDesktopPopover) return;
    if (!open) {
      window.favSongsDesktop?.updateTourPopover?.(null);
      return;
    }
    window.favSongsDesktop?.updateTourPopover?.({
      step,
      language,
      theme,
      dontShowAgain,
      placement: current.placement,
      targetRect,
    });
  }, [
    useDesktopPopover,
    open,
    step,
    language,
    theme,
    dontShowAgain,
    current.placement,
    targetRect,
  ]);

  // Listen to actions coming from Electron floating tour window
  useEffect(() => {
    if (!open || !useDesktopPopover) return;
    const unsub = window.favSongsDesktop?.onTourAction?.((action: TourPopoverAction) => {
      if (action.type === "next") {
        setStep((s) => (s < tourSteps.length - 1 ? s + 1 : s));
      } else if (action.type === "prev") {
        setStep((s) => (s > 0 ? s - 1 : s));
      } else if (action.type === "jump" && typeof action.step === "number") {
        setStep(Math.max(0, Math.min(tourSteps.length - 1, action.step)));
      } else if (action.type === "toggleDontShow" && typeof action.checked === "boolean") {
        toggleDontShow(action.checked);
      } else if (action.type === "close") {
        handleClose();
      }
    });
    return () => unsub?.();
  }, [open, useDesktopPopover, tourSteps.length, toggleDontShow, handleClose]);

  // Hide floating window on unmount
  useEffect(() => {
    return () => {
      window.favSongsDesktop?.updateTourPopover?.(null);
    };
  }, []);

  // Keyboard navigation when main window has focus
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
      else if (e.key === "ArrowRight") {
        setStep((s) => (s < tourSteps.length - 1 ? s + 1 : s));
      } else if (e.key === "ArrowLeft") {
        setStep((s) => (s > 0 ? s - 1 : s));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, handleClose, tourSteps.length]);

  if (!open) return null;

  const hole = targetRect
    ? {
        x: Math.max(4, targetRect.left - SPOTLIGHT_PAD),
        y: Math.max(4, targetRect.top - SPOTLIGHT_PAD),
        w: Math.min(viewport.w - 8, targetRect.width + SPOTLIGHT_PAD * 2),
        h: Math.min(viewport.h - 8, targetRect.height + SPOTLIGHT_PAD * 2),
      }
    : null;

  const fallbackPos = !useDesktopPopover
    ? computeNonOverlappingPosition(
        hole,
        Math.min(cardSize.width, viewport.w - 24),
        Math.min(cardSize.height, viewport.h - 24),
        current.placement,
        { x: 0, y: 0, w: viewport.w, h: viewport.h },
        16,
        12
      )
    : { x: 0, y: 0 };

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true">
      {/* SVG Spotlight Mask */}
      <svg
        className="pointer-events-auto fixed inset-0 h-full w-full"
        width={viewport.w}
        height={viewport.h}
        onClick={handleClose}
      >
        <defs>
          <mask id="favsongs-tour-mask">
            <rect x="0" y="0" width={viewport.w} height={viewport.h} fill="white" />
            {hole && (
              <rect
                x={hole.x}
                y={hole.y}
                width={hole.w}
                height={hole.h}
                rx={16}
                ry={16}
                fill="black"
                className="transition-all duration-300 ease-out"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width={viewport.w}
          height={viewport.h}
          fill="rgba(10, 10, 14, 0.62)"
          mask="url(#favsongs-tour-mask)"
        />
      </svg>

      {/* Highlighted Target Ring */}
      {hole && (
        <div
          className="animate-tour-ring pointer-events-none fixed rounded-2xl border-2 transition-all duration-300 ease-out"
          style={{
            left: hole.x,
            top: hole.y,
            width: hole.w,
            height: hole.h,
            borderColor: current.color,
            boxShadow: `0 0 0 4px ${current.color}28, 0 16px 40px -12px ${current.color}55`,
          }}
        />
      )}

      {/* Web-browser fallback card (Desktop mode uses floating Electron child window) */}
      {!useDesktopPopover && (
        <div
          ref={cardRef}
          onClick={(e) => e.stopPropagation()}
          style={{
            transform: `translate3d(${fallbackPos.x}px, ${fallbackPos.y}px, 0)`,
          }}
          className="fixed top-0 left-0 max-h-[calc(100vh-24px)] max-w-[calc(100vw-24px)] overflow-y-auto transition-transform duration-300 ease-out"
        >
          <TourCardContent
            step={step}
            steps={tourSteps}
            language={language}
            dontShowAgain={dontShowAgain}
            onToggleDontShow={toggleDontShow}
            onPrev={() => setStep((s) => (s > 0 ? s - 1 : s))}
            onNext={() => setStep((s) => (s < tourSteps.length - 1 ? s + 1 : s))}
            onJump={(idx) => setStep(idx)}
            onClose={handleClose}
            className="shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
