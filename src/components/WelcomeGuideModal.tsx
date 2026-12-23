import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  computeNonOverlappingPosition,
  getTourSteps,
  GUIDE_STORAGE_KEY,
} from "../lib/tourSteps";
import type { Language, SystemStatus, ThemeMode } from "../types";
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

function isTrulyVisible(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 4 || rect.height <= 4) return false;

  let cur: Element | null = el;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      Number(style.opacity) < 0.05
    ) {
      return false;
    }
    if (
      (style.overflow === "hidden" ||
        style.overflowY === "hidden" ||
        style.overflowX === "hidden") &&
      cur !== el
    ) {
      const pr = cur.getBoundingClientRect();
      if (pr.width <= 2 || pr.height <= 2) return false;
    }
    cur = cur.parentElement;
  }
  return true;
}

export function WelcomeGuideModal({
  open,
  language,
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
  const [cardSize, setCardSize] = useState({ width: 410, height: 380 });

  const cardRef = useRef<HTMLDivElement | null>(null);
  const initialTabRef = useRef<NavTab>(activeTab);
  const wasOpenRef = useRef(false);
  const lastNavKeyRef = useRef<string>("");

  const tourSteps = getTourSteps(language);
  const current = tourSteps[step] || tourSteps[0];

  // Always dismiss any legacy Electron child tour window when mounting/opening
  useEffect(() => {
    window.favSongsDesktop?.updateTourPopover?.(null);
  }, []);

  // Track open transitions & initialize state
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      initialTabRef.current = activeTab;
      lastNavKeyRef.current = "";
      setStep(0);
      try {
        setDontShowAgain(Boolean(localStorage.getItem(GUIDE_STORAGE_KEY)));
      } catch {
        setDontShowAgain(false);
      }
    }
    wasOpenRef.current = open;
  }, [open, activeTab]);

  // Switch to the step's target tab only when entering a step (never fights user clicks)
  useEffect(() => {
    if (!open) return;
    const navKey = `${step}:${current.tab}`;
    if (lastNavKeyRef.current !== navKey) {
      lastNavKeyRef.current = navKey;
      if (activeTab !== current.tab) {
        onNavigateTab(current.tab);
      }
    }
  }, [open, step, current.tab, activeTab, onNavigateTab]);

  const findVisibleTarget = useCallback((selector: string): Element | null => {
    const parts = selector
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const part of parts) {
      const matches = document.querySelectorAll(part);
      for (const el of matches) {
        if (isTrulyVisible(el)) return el;
      }
    }
    return null;
  }, []);

  const measureTarget = useCallback(() => {
    if (!open) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport({ w: vw, h: vh });

    const el = findVisibleTarget(current.selector);
    if (!el) {
      setTargetRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    // Clip rect to current visible viewport so off-screen portions never skew placement
    const left = Math.max(0, r.left);
    const top = Math.max(0, r.top);
    const right = Math.min(vw, r.right);
    const bottom = Math.min(vh, r.bottom);
    const width = Math.max(0, right - left);
    const height = Math.max(0, bottom - top);

    if (width > 4 && height > 4) {
      setTargetRect({ left, top, width, height });
    } else {
      setTargetRect(null);
    }
  }, [open, current.selector, findVisibleTarget]);

  useLayoutEffect(() => {
    if (!open) return;
    const el = findVisibleTarget(current.selector);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    }
    const raf = requestAnimationFrame(measureTarget);
    const t1 = setTimeout(measureTarget, 120);
    const t2 = setTimeout(measureTarget, 340);
    const t3 = setTimeout(measureTarget, 650);

    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);
    window.visualViewport?.addEventListener("resize", measureTarget);
    window.visualViewport?.addEventListener("scroll", measureTarget);

    const ro = new ResizeObserver(measureTarget);
    ro.observe(document.documentElement);
    if (el) ro.observe(el);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
      window.visualViewport?.removeEventListener("resize", measureTarget);
      window.visualViewport?.removeEventListener("scroll", measureTarget);
      ro.disconnect();
    };
  }, [open, step, activeTab, status?.hasCoreDna, current.selector, findVisibleTarget, measureTarget]);

  // Measure rendered tour card size dynamically (handles image slide changes, zoom, and window resize)
  useLayoutEffect(() => {
    if (!open) return;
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
  }, [open, step, language, viewport.w, viewport.h]);

  const handleClose = useCallback(() => {
    window.favSongsDesktop?.updateTourPopover?.(null);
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

  // Keyboard navigation (ignore when typing in inputs; never auto-close on Escape)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      if (e.key === "ArrowRight") {
        setStep((s) => (s < tourSteps.length - 1 ? s + 1 : s));
      } else if (e.key === "ArrowLeft") {
        setStep((s) => (s > 0 ? s - 1 : s));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, tourSteps.length]);

  if (!open) return null;

  const hole = targetRect
    ? {
        x: Math.max(4, targetRect.left - SPOTLIGHT_PAD),
        y: Math.max(4, targetRect.top - SPOTLIGHT_PAD),
        w: Math.min(viewport.w - 8, targetRect.width + SPOTLIGHT_PAD * 2),
        h: Math.min(viewport.h - 8, targetRect.height + SPOTLIGHT_PAD * 2),
      }
    : null;

  const effectiveCardW = Math.min(cardSize.width, Math.max(280, viewport.w - 24));
  const effectiveCardH = Math.min(cardSize.height, Math.max(200, viewport.h - 24));

  const cardPos = computeNonOverlappingPosition(
    hole,
    effectiveCardW,
    effectiveCardH,
    current.placement,
    { x: 0, y: 0, w: viewport.w, h: viewport.h },
    16,
    12
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-50" role="dialog" aria-modal="false">
      {/* SVG Spotlight Mask — click-through so user can interact freely without ever dismissing the tour */}
      <svg
        className="pointer-events-none fixed inset-0 h-full w-full"
        width={viewport.w}
        height={viewport.h}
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

      {/* In-window non-overlapping tour card (exact 1:1 coordinate space at every size & zoom level) */}
      <div
        ref={cardRef}
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: `translate3d(${cardPos.x}px, ${cardPos.y}px, 0)`,
        }}
        className="pointer-events-auto fixed top-0 left-0 max-h-[calc(100vh-24px)] max-w-[calc(100vw-24px)] overflow-y-auto rounded-2xl shadow-[0_24px_60px_-14px_rgba(0,0,0,0.48)] transition-transform duration-300 ease-out"
      >
        <TourCardContent
          step={step}
          steps={tourSteps}
          language={language}
          dontShowAgain={dontShowAgain}
          onToggleDontShow={toggleDontShow}
          onPrev={() => setStep((s) => Math.max(0, s - 1))}
          onNext={() => setStep((s) => Math.min(tourSteps.length - 1, s + 1))}
          onJump={(idx) => setStep(idx)}
          onClose={handleClose}
        />
      </div>
    </div>
  );
}
