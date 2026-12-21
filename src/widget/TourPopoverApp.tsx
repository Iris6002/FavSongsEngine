import { useEffect, useRef, useState } from "react";
import { TourCardContent } from "../components/TourCardContent";
import { getTourSteps } from "../lib/tourSteps";
import type { TourPopoverAction, TourPopoverState } from "../types";

export function TourPopoverApp() {
  const [state, setState] = useState<TourPopoverState | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsub = window.favSongsDesktop?.onTourState?.((next) => {
      setState(next);
    });
    return () => unsub?.();
  }, []);

  useEffect(() => {
    if (!state) return;
    document.documentElement.classList.toggle("dark", state.theme === "dark");
  }, [state?.theme]);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || !state) return;

    const sendSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 10 && rect.height > 10) {
        window.favSongsDesktop?.sendTourCardSize?.({
          width: Math.ceil(rect.width),
          height: Math.ceil(rect.height),
        });
      }
    };

    const raf = requestAnimationFrame(sendSize);
    const ro = new ResizeObserver(sendSize);
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [state?.step, state?.language]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        window.favSongsDesktop?.sendTourAction?.({ type: "close" });
      } else if (e.key === "ArrowRight") {
        window.favSongsDesktop?.sendTourAction?.({ type: "next" });
      } else if (e.key === "ArrowLeft") {
        window.favSongsDesktop?.sendTourAction?.({ type: "prev" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!state) return null;

  const steps = getTourSteps(state.language);
  const send = (action: TourPopoverAction) => {
    window.favSongsDesktop?.sendTourAction?.(action);
  };

  return (
    <div className="flex h-screen w-screen items-start justify-start bg-transparent p-5 select-none">
      <div ref={cardRef} className="inline-block">
        <TourCardContent
          step={state.step}
          steps={steps}
          language={state.language}
          dontShowAgain={state.dontShowAgain}
          onToggleDontShow={(checked) => send({ type: "toggleDontShow", checked })}
          onPrev={() => send({ type: "prev" })}
          onNext={() => send({ type: "next" })}
          onJump={(idx) => send({ type: "jump", step: idx })}
          onClose={() => send({ type: "close" })}
          className="shadow-[0_20px_50px_-12px_rgba(0,0,0,0.45)]"
        />
      </div>
    </div>
  );
}
