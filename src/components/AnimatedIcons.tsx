import { useEffect, useRef } from "react";
import type { ThemeMode } from "../types";

interface IconProps {
  hovered?: boolean;
  className?: string;
}

/**
 * Settings Gear:
 * - On hover: fast burst spin that decays into a very slow continuous rotation.
 * - On unhover: smoothly reverses back to its upright 0deg resting position.
 */
export function SettingsGearIcon({ hovered = false, className = "h-4 w-4" }: IconProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const hoveredRef = useRef(hovered);
  const angleRef = useRef(0);
  const velRef = useRef(0);
  const targetRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  useEffect(() => {
    const prev = hoveredRef.current;
    hoveredRef.current = hovered;

    if (hovered && !prev) {
      velRef.current = 380;
    } else if (!hovered && prev) {
      targetRef.current = Math.floor(angleRef.current / 360) * 360;
      velRef.current = Math.min(velRef.current, 0);
    }

    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;

      if (hoveredRef.current) {
        velRef.current += (24 - velRef.current) * (1 - Math.exp(-dt * 4.5));
        angleRef.current += velRef.current * dt;
        if (svgRef.current) {
          svgRef.current.style.transform = `rotate(${angleRef.current.toFixed(2)}deg)`;
        }
        rafRef.current = requestAnimationFrame(tick);
      } else {
        const diff = targetRef.current - angleRef.current;
        velRef.current = velRef.current * Math.exp(-dt * 9) + diff * 18 * dt;
        angleRef.current += velRef.current * dt * 6;
        if (Math.abs(diff) < 0.25 && Math.abs(velRef.current) < 1.2) {
          angleRef.current = 0;
          velRef.current = 0;
          if (svgRef.current) {
            svgRef.current.style.transform = "rotate(0deg)";
          }
          rafRef.current = null;
          return;
        }
        if (svgRef.current) {
          svgRef.current.style.transform = `rotate(${angleRef.current.toFixed(2)}deg)`;
        }
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [hovered]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{ willChange: "transform" }}
    >
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

/**
 * Compass:
 * - On hover: magnetic needle sweeps and oscillates gently around true north-east.
 * - On unhover: springs smoothly back to resting 0deg.
 */
export function CompassNeedleIcon({ hovered = false, className = "h-4 w-4" }: IconProps) {
  const needleRef = useRef<SVGGElement | null>(null);
  const hoveredRef = useRef(hovered);
  const angleRef = useRef(0);
  const velRef = useRef(0);
  const timeRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  useEffect(() => {
    const prev = hoveredRef.current;
    hoveredRef.current = hovered;
    if (hovered && !prev) {
      velRef.current += 280;
    }

    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;
      timeRef.current += dt;

      const target = hoveredRef.current
        ? 26 + Math.sin(timeRef.current * 4.2) * 8
        : 0;
      const stiffness = hoveredRef.current ? 110 : 145;
      const damping = hoveredRef.current ? 10 : 13;

      const force = (target - angleRef.current) * stiffness;
      velRef.current = (velRef.current + force * dt) * Math.exp(-damping * dt);
      angleRef.current += velRef.current * dt;

      if (needleRef.current) {
        needleRef.current.style.transform = `rotate(${angleRef.current.toFixed(2)}deg)`;
      }

      if (
        !hoveredRef.current &&
        Math.abs(angleRef.current) < 0.15 &&
        Math.abs(velRef.current) < 0.6
      ) {
        angleRef.current = 0;
        velRef.current = 0;
        if (needleRef.current) {
          needleRef.current.style.transform = "rotate(0deg)";
        }
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [hovered]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="10" />
      <g ref={needleRef} style={{ transformOrigin: "12px 12px", willChange: "transform" }}>
        <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
      </g>
    </svg>
  );
}

/**
 * Evaluate (SearchCheck):
 * - On hover: magnifying lens sweeps in an expressive inspection orbit with slight zoom
 *   while the inner checkmark visibly draws/pulses in.
 * - On unhover: smoothly glides back to resting center.
 */
export function EvaluateScanIcon({ hovered = false, className = "h-4 w-4" }: IconProps) {
  const groupRef = useRef<SVGGElement | null>(null);
  const checkRef = useRef<SVGPathElement | null>(null);
  const hoveredRef = useRef(hovered);
  const stateRef = useRef({ x: 0, y: 0, r: 0, s: 1, t: 0, checkDraw: 1 });
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  useEffect(() => {
    const prev = hoveredRef.current;
    hoveredRef.current = hovered;
    if (hovered && !prev) {
      stateRef.current.t = 0;
      stateRef.current.checkDraw = 0;
    }

    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;
      const st = stateRef.current;
      st.t += dt;

      const targetX = hoveredRef.current ? Math.sin(st.t * 3.4) * 2.2 : 0;
      const targetY = hoveredRef.current ? Math.cos(st.t * 3.4) * 1.6 - 0.8 : 0;
      const targetR = hoveredRef.current ? Math.sin(st.t * 3.4) * 14 : 0;
      const targetS = hoveredRef.current ? 1.09 : 1;

      const lerp = 1 - Math.exp(-dt * 10);
      st.x += (targetX - st.x) * lerp;
      st.y += (targetY - st.y) * lerp;
      st.r += (targetR - st.r) * lerp;
      st.s += (targetS - st.s) * lerp;
      st.checkDraw += (1 - st.checkDraw) * (1 - Math.exp(-dt * 7));

      if (groupRef.current) {
        groupRef.current.style.transform = `translate(${st.x.toFixed(2)}px, ${st.y.toFixed(2)}px) rotate(${st.r.toFixed(2)}deg) scale(${st.s.toFixed(3)})`;
      }
      if (checkRef.current) {
        const dashOffset = Math.max(0, (1 - st.checkDraw) * 12);
        checkRef.current.style.strokeDashoffset = dashOffset.toFixed(2);
      }

      if (
        !hoveredRef.current &&
        Math.abs(st.x) < 0.02 &&
        Math.abs(st.y) < 0.02 &&
        Math.abs(st.r) < 0.1 &&
        Math.abs(st.s - 1) < 0.003
      ) {
        st.x = 0;
        st.y = 0;
        st.r = 0;
        st.s = 1;
        st.checkDraw = 1;
        if (groupRef.current) {
          groupRef.current.style.transform = "translate(0px, 0px) rotate(0deg) scale(1)";
        }
        if (checkRef.current) {
          checkRef.current.style.strokeDashoffset = "0";
        }
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [hovered]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <g ref={groupRef} style={{ transformOrigin: "11px 11px", willChange: "transform" }}>
        <path
          ref={checkRef}
          d="m8 11 2 2 4-4"
          strokeDasharray="12"
          strokeDashoffset="0"
        />
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </g>
    </svg>
  );
}

/**
 * Profile (FileText):
 * - On hover: document tilts/lifts expressively while the 3 text lines visibly write across
 *   left-to-right in a staggered cascade.
 * - On unhover: smoothly settles upright with full lines.
 */
export function ProfileDocIcon({ hovered = false, className = "h-4 w-4" }: IconProps) {
  const docRef = useRef<SVGGElement | null>(null);
  const line1Ref = useRef<SVGLineElement | null>(null);
  const line2Ref = useRef<SVGLineElement | null>(null);
  const line3Ref = useRef<SVGLineElement | null>(null);
  const hoveredRef = useRef(hovered);
  const phaseRef = useRef(0);
  const tiltRef = useRef(0);
  const liftRef = useRef(0);
  const blendRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  useEffect(() => {
    const prev = hoveredRef.current;
    hoveredRef.current = hovered;
    if (hovered && !prev) {
      phaseRef.current = 0;
    }

    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;
      phaseRef.current += dt * 4.5;

      const lerp = 1 - Math.exp(-dt * 10);
      const targetBlend = hoveredRef.current ? 1 : 0;
      blendRef.current += (targetBlend - blendRef.current) * lerp;
      tiltRef.current += ((hoveredRef.current ? -7.5 : 0) - tiltRef.current) * lerp;
      liftRef.current += ((hoveredRef.current ? -1.4 : 0) - liftRef.current) * lerp;

      if (docRef.current) {
        docRef.current.style.transform = `translateY(${liftRef.current.toFixed(2)}px) rotate(${tiltRef.current.toFixed(2)}deg)`;
      }

      const b = blendRef.current;
      const p = phaseRef.current;

      // Clear staggered writing wave (0.15 -> 1.0)
      const w1 = 1 - b * (0.75 * (0.5 + 0.5 * Math.sin(p)));
      const w2 = 1 - b * (0.82 * (0.5 + 0.5 * Math.sin(p - 1.15)));
      const w3 = 1 - b * (0.82 * (0.5 + 0.5 * Math.sin(p - 2.3)));

      if (line1Ref.current) line1Ref.current.setAttribute("x2", (8 + 2.5 * w1).toFixed(2));
      if (line2Ref.current) line2Ref.current.setAttribute("x2", (8 + 8 * w2).toFixed(2));
      if (line3Ref.current) line3Ref.current.setAttribute("x2", (8 + 8 * w3).toFixed(2));

      if (!hoveredRef.current && b < 0.01 && Math.abs(tiltRef.current) < 0.1) {
        blendRef.current = 0;
        tiltRef.current = 0;
        liftRef.current = 0;
        if (docRef.current) docRef.current.style.transform = "translateY(0px) rotate(0deg)";
        if (line1Ref.current) line1Ref.current.setAttribute("x2", "10.5");
        if (line2Ref.current) line2Ref.current.setAttribute("x2", "16");
        if (line3Ref.current) line3Ref.current.setAttribute("x2", "16");
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [hovered]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <g ref={docRef} style={{ transformOrigin: "12px 12px", willChange: "transform" }}>
        <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
        <path d="M14 2v4a2 2 0 0 0 2 2h4" />
        <line ref={line1Ref} x1="8" y1="9" x2="10.5" y2="9" />
        <line ref={line2Ref} x1="8" y1="13" x2="16" y2="13" />
        <line ref={line3Ref} x1="8" y1="17" x2="16" y2="17" />
      </g>
    </svg>
  );
}

/**
 * Plus:
 * - Smooth spring 90deg rotation + slight pop on hover, reversing cleanly on unhover.
 */
export function PlusSpringIcon({ hovered = false, className = "h-3.5 w-3.5" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{
        transform: hovered ? "rotate(90deg) scale(1.08)" : "rotate(0deg) scale(1)",
        transition: "transform 340ms cubic-bezier(0.34, 1.56, 0.64, 1)",
        willChange: "transform",
      }}
    >
      <path d="M5 12h14" />
      <path d="M12 5v14" />
    </svg>
  );
}

/**
 * Vinyl Disc:
 * - Accelerates into smooth turntable spin on hover.
 * - Coasts smoothly to a natural stop with friction on unhover.
 */
export function VinylDiscIcon({ hovered = false, className = "h-4 w-4" }: IconProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const hoveredRef = useRef(hovered);
  const angleRef = useRef(0);
  const velRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  useEffect(() => {
    hoveredRef.current = hovered;
    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;

      if (hoveredRef.current) {
        velRef.current += (150 - velRef.current) * (1 - Math.exp(-dt * 5));
      } else {
        velRef.current *= Math.exp(-dt * 3.4);
      }

      angleRef.current = (angleRef.current + velRef.current * dt) % 360;
      if (svgRef.current) {
        svgRef.current.style.transform = `rotate(${angleRef.current.toFixed(2)}deg)`;
      }

      if (!hoveredRef.current && velRef.current < 0.8) {
        velRef.current = 0;
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [hovered]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{ willChange: "transform" }}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M6 12c0-1.7.7-3.2 1.8-4.2" />
      <circle cx="12" cy="12" r="2" />
      <path d="M18 12c0 1.7-.7 3.2-1.8 4.2" />
    </svg>
  );
}

/**
 * Theme Toggle (Moon / Sun):
 * - Smooth spring tilt / rotation on hover, reversing cleanly on unhover.
 */
export function ThemeToggleIcon({
  theme,
  hovered = false,
  className = "h-3.5 w-3.5",
}: IconProps & { theme: ThemeMode }) {
  if (theme === "light") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        style={{
          transform: hovered ? "rotate(-22deg) scale(1.08)" : "rotate(0deg) scale(1)",
          transition: "transform 340ms cubic-bezier(0.34, 1.56, 0.64, 1)",
          willChange: "transform",
        }}
      >
        <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{
        transform: hovered ? "rotate(45deg) scale(1.08)" : "rotate(0deg) scale(1)",
        transition: "transform 360ms cubic-bezier(0.34, 1.56, 0.64, 1)",
        willChange: "transform",
      }}
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}

/**
 * Brand AudioLines:
 * - 5 equalizer bars that dance smoothly when hovered or when music is playing.
 * - Smoothly settles back to resting heights when idle.
 */
export function BrandWaveIcon({
  hovered = false,
  active = false,
  className = "h-4 w-4",
}: IconProps & { active?: boolean }) {
  const barRefs = useRef<Array<SVGLineElement | null>>([]);
  const runningRef = useRef(hovered || active);
  const phaseRef = useRef(0);
  const blendRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  useEffect(() => {
    runningRef.current = hovered || active;
    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const baseHalf = [2, 5.5, 9, 4.5, 2];
    const xs = [4, 8, 12, 16, 20];

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;
      phaseRef.current += dt * 5.2;

      const targetBlend = runningRef.current ? 1 : 0;
      blendRef.current += (targetBlend - blendRef.current) * (1 - Math.exp(-dt * 8));

      const b = blendRef.current;
      const p = phaseRef.current;

      for (let i = 0; i < 5; i++) {
        const el = barRefs.current[i];
        if (!el) continue;
        const osc = 2.5 + 6.5 * (0.5 + 0.5 * Math.sin(p + i * 1.15));
        const half = baseHalf[i] * (1 - b) + osc * b;
        el.setAttribute("x1", String(xs[i]));
        el.setAttribute("x2", String(xs[i]));
        el.setAttribute("y1", (12 - half).toFixed(2));
        el.setAttribute("y2", (12 + half).toFixed(2));
      }

      if (!runningRef.current && b < 0.01) {
        blendRef.current = 0;
        for (let i = 0; i < 5; i++) {
          const el = barRefs.current[i];
          if (!el) continue;
          el.setAttribute("y1", String(12 - baseHalf[i]));
          el.setAttribute("y2", String(12 + baseHalf[i]));
        }
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [hovered, active]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <line ref={(el) => { barRefs.current[0] = el; }} x1="4" y1="10" x2="4" y2="14" />
      <line ref={(el) => { barRefs.current[1] = el; }} x1="8" y1="6.5" x2="8" y2="17.5" />
      <line ref={(el) => { barRefs.current[2] = el; }} x1="12" y1="3" x2="12" y2="21" />
      <line ref={(el) => { barRefs.current[3] = el; }} x1="16" y1="7.5" x2="16" y2="16.5" />
      <line ref={(el) => { barRefs.current[4] = el; }} x1="20" y1="10" x2="20" y2="14" />
    </svg>
  );
}

/**
 * Activity Pulse:
 * - On hover: ECG heartbeat wave travels smoothly across the line.
 */
export function ActivityPulseIcon({ hovered = false, className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`${className} transition-transform duration-300 ${hovered ? "scale-110" : "scale-100"}`}
    >
      <path
        d="M22 12h-4l-3 9L9 3l-3 9H2"
        style={{
          strokeDasharray: 54,
          strokeDashoffset: hovered ? 0 : 0,
          transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
          transformOrigin: "center",
          transform: hovered ? "scaleY(1.12)" : "scaleY(1)",
        }}
      />
    </svg>
  );
}

/**
 * Sparkle Twinkle:
 * - On hover: gentle 22deg spring rotation & scale pop.
 */
export function SparkleTwinkleIcon({ hovered = false, className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{
        transition: "transform 320ms cubic-bezier(0.22, 1, 0.36, 1)",
        transform: hovered ? "rotate(22deg) scale(1.12)" : "rotate(0deg) scale(1)",
      }}
    >
      <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
      <path d="M20 3v4" />
      <path d="M22 5h-4" />
    </svg>
  );
}

/**
 * Refresh Spin:
 * - On hover: crisp counter-clockwise spin snap.
 */
export function RefreshSpinIcon({ hovered = false, className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{
        transition: "transform 420ms cubic-bezier(0.22, 1, 0.36, 1)",
        transform: hovered ? "rotate(-180deg)" : "rotate(0deg)",
      }}
    >
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

/**
 * Stop Square:
 * - On hover: subtle spring scale pop.
 */
export function StopSquareIcon({ hovered = false, className = "h-3.5 w-3.5" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      style={{
        transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
        transform: hovered ? "scale(0.86) rotate(6deg)" : "scale(1) rotate(0deg)",
      }}
    >
      <rect x="4" y="4" width="16" height="16" rx="3" />
    </svg>
  );
}

/**
 * Guide Book:
 * - On hover: gently opens pages and tilts upright with a crisp spring.
 */
export function GuideBookIcon({ hovered = false, className = "h-3.5 w-3.5" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{
        transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
        transform: hovered ? "translateY(-1px) rotate(-6deg) scale(1.08)" : "translateY(0) rotate(0deg) scale(1)",
      }}
    >
      <path d="M12 7v14" />
      <path
        d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"
        style={{
          transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
          transformOrigin: "12px 14px",
          transform: hovered ? "scaleX(1.06)" : "scaleX(1)",
        }}
      />
    </svg>
  );
}

/**
 * Chevron Toggle:
 * - Rotates 180deg when expanded, nudges gently on hover.
 */
export function ChevronToggleIcon({
  hovered = false,
  expanded = false,
  className = "h-4 w-4",
}: IconProps & { expanded?: boolean }) {
  const rot = expanded ? 180 : 0;
  const nudge = hovered ? (expanded ? -1.5 : 1.5) : 0;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{
        transition: "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)",
        transform: `translateY(${nudge}px) rotate(${rot}deg)`,
      }}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

/**
 * Search Lens:
 * - On hover: subtle zoom & tilt.
 */
export function SearchLensIcon({ hovered = false, className = "h-3.5 w-3.5" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{
        transition: "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)",
        transform: hovered ? "scale(1.12) rotate(-8deg)" : "scale(1) rotate(0deg)",
      }}
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

/**
 * Undo Arc:
 * - On hover: rotates counter-clockwise to signal reverting a change.
 */
export function UndoArcIcon({ hovered = false, className = "h-3.5 w-3.5" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{
        transition: "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)",
        transform: hovered ? "rotate(-28deg) scale(1.06)" : "rotate(0deg) scale(1)",
      }}
    >
      <path d="M3 7v6h6" />
      <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
    </svg>
  );
}

/**
 * Sliders Tune:
 * - On hover: knobs slide subtly in opposite directions.
 */
export function SlidersTuneIcon({ hovered = false, className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <line x1="4" y1="21" x2="4" y2="14" />
      <line x1="4" y1="10" x2="4" y2="3" />
      <line x1="12" y1="21" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12" y2="3" />
      <line x1="20" y1="21" x2="20" y2="16" />
      <line x1="20" y1="12" x2="20" y2="3" />
      <line
        x1="2"
        y1="14"
        x2="6"
        y2="14"
        style={{
          transition: "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)",
          transform: hovered ? "translateY(-2px)" : "translateY(0px)",
        }}
      />
      <line
        x1="10"
        y1="8"
        x2="14"
        y2="8"
        style={{
          transition: "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)",
          transform: hovered ? "translateY(2px)" : "translateY(0px)",
        }}
      />
      <line
        x1="18"
        y1="16"
        x2="22"
        y2="16"
        style={{
          transition: "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)",
          transform: hovered ? "translateY(-2px)" : "translateY(0px)",
        }}
      />
    </svg>
  );
}

/**
 * Download Pulse:
 * - On hover: downward arrow nudges smoothly into the tray.
 */
export function DownloadPulseIcon({ hovered = false, className = "h-3.5 w-3.5" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <g
        style={{
          transition: "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)",
          transform: hovered ? "translateY(2.2px)" : "translateY(0px)",
        }}
      >
        <polyline points="7 10 12 15 17 10" />
        <line x1="12" y1="15" x2="12" y2="3" />
      </g>
    </svg>
  );
}
