import { useEffect, useRef } from "react";

interface AmbientBackdropProps {
  accentHex: string;
  isPlaying: boolean;
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [224, 90, 71];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? [224, 90, 71] : [r, g, b];
}

export function AmbientBackdrop({ accentHex, isPlaying }: AmbientBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetRgbRef = useRef<[number, number, number]>(parseHex(accentHex));
  const isPlayingRef = useRef(isPlaying);

  useEffect(() => {
    targetRgbRef.current = parseHex(accentHex);
  }, [accentHex]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    let rafId = 0;
    let lastTime = performance.now();
    let phase = 0;
    let speed = isPlayingRef.current ? 1.55 : 0.75;
    let amp = isPlayingRef.current ? 1.4 : 1.0;
    const rgb: [number, number, number] = [...targetRgbRef.current];

    const drawWave = (
      yBase: number,
      freq1: number,
      freq2: number,
      speedMul1: number,
      speedMul2: number,
      amp1: number,
      amp2: number,
      phaseOffset: number,
      lineWidth: number,
      alphaMax: number,
      glowBlur: number
    ) => {
      const [r, g, b] = rgb.map((v) => Math.round(v));
      const grad = ctx.createLinearGradient(0, 0, width, 0);
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
      grad.addColorStop(0.22, `rgba(${r}, ${g}, ${b}, ${(alphaMax * 0.6).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${alphaMax.toFixed(3)})`);
      grad.addColorStop(0.82, `rgba(${r}, ${g}, ${b}, ${(alphaMax * 0.55).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

      ctx.save();
      ctx.beginPath();
      const step = 12;
      for (let x = 0; x <= width + step; x += step) {
        const y =
          yBase +
          Math.sin(x * freq1 - phase * speedMul1 + phaseOffset) * amp1 * amp +
          Math.sin(x * freq2 - phase * speedMul2 + phaseOffset * 0.6) * amp2 * amp;
        if (x === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.strokeStyle = grad;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = "round";
      if (glowBlur > 0) {
        ctx.shadowColor = `rgba(${r}, ${g}, ${b}, 0.62)`;
        ctx.shadowBlur = glowBlur;
      }
      ctx.stroke();
      ctx.restore();
    };

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const targetSpeed = isPlayingRef.current ? 1.6 : 0.78;
      const targetAmp = isPlayingRef.current ? 1.42 : 1.0;
      const lerp = 1 - Math.exp(-dt * 3.5);

      speed += (targetSpeed - speed) * lerp;
      amp += (targetAmp - amp) * lerp;

      const targetRgb = targetRgbRef.current;
      rgb[0] += (targetRgb[0] - rgb[0]) * lerp;
      rgb[1] += (targetRgb[1] - rgb[1]) * lerp;
      rgb[2] += (targetRgb[2] - rgb[2]) * lerp;

      phase += dt * speed;

      ctx.clearRect(0, 0, width, height);

      // 3 layered sinusoidal soundwave ribbons flowing left -> right at distinct speeds with soft glow
      drawWave(height * 0.48, 0.0044, 0.0086, 1.0, 1.35, 34, 14, 0, 2.2, 0.86, 20);
      drawWave(height * 0.56, 0.0034, 0.0068, 0.42, 0.65, 40, 16, 1.9, 1.6, 0.64, 16);
      drawWave(height * 0.40, 0.0056, 0.0102, 1.95, 2.4, 22, 9, 3.5, 1.15, 0.52, 12);

      if (!reducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      <div
        className="absolute -top-32 right-[6%] h-[420px] w-[420px] rounded-full opacity-[0.19] blur-[110px] transition-colors duration-700 dark:opacity-[0.25]"
        style={{ backgroundColor: accentHex }}
      />
      <div
        className="absolute -bottom-36 left-[18%] h-[360px] w-[360px] rounded-full opacity-[0.14] blur-[100px] transition-colors duration-700 dark:opacity-[0.20]"
        style={{ backgroundColor: accentHex }}
      />
      <canvas ref={canvasRef} className="h-full w-full" />
    </div>
  );
}
