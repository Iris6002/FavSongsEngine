import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import type { Language } from "../types";

interface ScrollToTracksButtonProps {
  /** Number of tracks currently rendered in the discovery/hunt list */
  trackCount: number;
  language: Language;
}

export function ScrollToTracksButton({ trackCount, language }: ScrollToTracksButtonProps) {
  const [visible, setVisible] = useState(false);
  const [hasShown, setHasShown] = useState(false);

  useEffect(() => {
    const mainEl = document.querySelector("main");
    if (!mainEl) return;

    const checkScroll = () => {
      if (trackCount < 1) {
        setVisible(false);
        return;
      }
      const distanceFromBottom = mainEl.scrollHeight - mainEl.scrollTop - mainEl.clientHeight;
      const shouldShow = distanceFromBottom > 64;
      setVisible(shouldShow);
      if (shouldShow) {
        setHasShown(true);
      }
    };

    const rafId = requestAnimationFrame(checkScroll);
    const timer1 = setTimeout(checkScroll, 180);
    const timer2 = setTimeout(checkScroll, 480);

    const resizeObserver = new ResizeObserver(checkScroll);
    resizeObserver.observe(mainEl);
    for (const child of Array.from(mainEl.children)) {
      resizeObserver.observe(child);
    }

    mainEl.addEventListener("scroll", checkScroll, { passive: true });
    window.addEventListener("resize", checkScroll, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timer1);
      clearTimeout(timer2);
      resizeObserver.disconnect();
      mainEl.removeEventListener("scroll", checkScroll);
      window.removeEventListener("resize", checkScroll);
    };
  }, [trackCount]);

  if (!hasShown && !visible) return null;
  if (trackCount < 1 && !visible) return null;

  const handleScrollBottom = () => {
    const mainEl = document.querySelector("main");
    if (!mainEl) return;
    mainEl.scrollTo({
      top: mainEl.scrollHeight,
      behavior: "smooth",
    });
  };

  return (
    <div
      className={`fixed bottom-24 left-[calc(50%+7.5rem)] z-30 -translate-x-1/2 ${
        visible ? "animate-arrow-pop-in" : "animate-arrow-swirl-out pointer-events-none"
      }`}
    >
      <button
        type="button"
        onClick={handleScrollBottom}
        aria-label={language === "vi" ? "Cuộn xuống dưới cùng" : "Scroll to bottom"}
        className="arrow-bob-host flex h-10 w-10 items-center justify-center text-[var(--accent)] drop-shadow-[0_3px_10px_rgba(0,0,0,0.22)] transition-transform hover:scale-110 active:scale-95"
      >
        <ChevronDown className="animate-arrow-bob h-8 w-8 stroke-[2.5]" />
      </button>
    </div>
  );
}
