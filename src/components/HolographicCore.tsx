import { useEffect, useRef } from 'react';
import type { CorePalette, CoreState } from '../types/jarvis';

interface HolographicCoreProps {
  state: CoreState;
  palette?: CorePalette;
  audioLevel?: number; // 0 to 1
  size?: number;
  intensity?: number; // 0.5 to 1.6
  interactive?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}

const PALETTES: Record<CorePalette, { primary: string; secondary: string; core: string; rgb: string }> = {
  cyan: {
    primary: '#22d3ee',
    secondary: '#3b82f6',
    core: '#e0f2fe',
    rgb: '34, 211, 238',
  },
  electric: {
    primary: '#38bdf8',
    secondary: '#2563eb',
    core: '#eff6ff',
    rgb: '56, 189, 248',
  },
  aurora: {
    primary: '#2dd4bf',
    secondary: '#0ea5e9',
    core: '#ecfeff',
    rgb: '45, 212, 191',
  },
  cobalt: {
    primary: '#60a5fa',
    secondary: '#1d4ed8',
    core: '#dbeafe',
    rgb: '96, 165, 250',
  },
};

export function HolographicCore({
  state,
  palette = 'cyan',
  audioLevel = 0,
  size = 280,
  intensity = 1,
  interactive = true,
  onClick,
  ariaLabel = 'Núcleo holográfico de JARVIS AI',
}: HolographicCoreProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  const audioRef = useRef(audioLevel);
  const paletteRef = useRef(palette);
  const intensityRef = useRef(intensity);
  const wakeWaveRef = useRef(0);

  stateRef.current = state;
  audioRef.current = audioLevel;
  paletteRef.current = palette;
  intensityRef.current = intensity;

  useEffect(() => {
    if (state === 'waking') {
      wakeWaveRef.current = 1;
    }
  }, [state]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2;
    const baseR = size * 0.23;

    // Precompute deterministic orbit particles
    const particles = Array.from({ length: 28 }, (_, i) => ({
      angle: (i / 28) * Math.PI * 2,
      radiusFactor: 1.38 + (i % 4) * 0.19,
      speed: (i % 2 === 0 ? 1 : -1) * (0.22 + (i % 5) * 0.08),
      size: 1.2 + (i % 3) * 0.65,
    }));

    let rafId = 0;
    let time = 0;
    let lastTs = performance.now();
    let smoothAudio = 0;

    const draw = (ts: number) => {
      const dt = Math.min((ts - lastTs) / 1000, 0.05);
      lastTs = ts;

      const currentState = stateRef.current;
      const colors = PALETTES[paletteRef.current];
      const power = intensityRef.current;

      const speedMult =
        prefersReduced
          ? 0.15
          : currentState === 'thinking'
            ? 2.3
            : currentState === 'waking'
              ? 2.8
              : currentState === 'speaking'
                ? 1.55
                : currentState === 'listening'
                  ? 1.3
                  : 0.72;

      time += dt * speedMult;

      const targetAudio =
        currentState === 'speaking'
          ? Math.max(audioRef.current, 0.26 + Math.abs(Math.sin(time * 4.7)) * 0.34 + Math.abs(Math.cos(time * 7.3)) * 0.2)
          : currentState === 'listening'
            ? Math.max(audioRef.current, 0.14 + Math.abs(Math.sin(time * 3.1)) * 0.16)
            : currentState === 'waking'
              ? 0.72
              : currentState === 'thinking'
                ? 0.25 + Math.abs(Math.sin(time * 3.8)) * 0.18
                : 0.04;

      smoothAudio += (targetAudio - smoothAudio) * Math.min(dt * 12, 1);

      if (wakeWaveRef.current > 0) {
        wakeWaveRef.current = Math.max(0, wakeWaveRef.current - dt * 0.85);
      }

      ctx.clearRect(0, 0, size, size);

      // 1. Ambient outer glow
      const auraR = baseR * (2.15 + smoothAudio * 0.55) * Math.min(power, 1.3);
      const aura = ctx.createRadialGradient(cx, cy, baseR * 0.2, cx, cy, auraR);
      const auraAlpha = Math.min(0.42, (0.18 + smoothAudio * 0.24) * power);
      aura.addColorStop(0, `rgba(${colors.rgb}, ${auraAlpha})`);
      aura.addColorStop(0.45, `rgba(37, 99, 235, ${auraAlpha * 0.48})`);
      aura.addColorStop(1, 'rgba(3, 7, 18, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
      ctx.fill();

      // 2. Wake shockwave ring
      if (wakeWaveRef.current > 0.01) {
        const progress = 1 - wakeWaveRef.current;
        const waveR = baseR * (0.9 + progress * 1.45);
        ctx.save();
        ctx.strokeStyle = `rgba(${colors.rgb}, ${wakeWaveRef.current * 0.85})`;
        ctx.lineWidth = 2.5 * wakeWaveRef.current + 0.5;
        ctx.beginPath();
        ctx.arc(cx, cy, waveR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Outer subtle segmented ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(time * 0.22);
      const outerR = baseR * 1.88;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 6; i++) {
        const start = (i * Math.PI) / 3 + 0.16;
        const end = start + Math.PI / 4.2;
        ctx.strokeStyle =
          i % 2 === 0 ? `rgba(${colors.rgb}, 0.48)` : 'rgba(59, 130, 246, 0.34)';
        ctx.beginPath();
        ctx.arc(0, 0, outerR, start, end);
        ctx.stroke();
      }
      ctx.restore();

      // 4. Counter-rotating dashed precision ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-time * 0.36);
      ctx.setLineDash([4, 9]);
      ctx.strokeStyle = `rgba(${colors.rgb}, 0.28)`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 1.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 5. Harmonic radial sound wave bars
      const bars = 64;
      const waveBaseR = baseR * 1.28;
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < bars; i++) {
        const angle = (i / bars) * Math.PI * 2 + time * 0.14;
        const harmonic =
          Math.sin(angle * 6 + time * 3.8) * 0.5 +
          Math.cos(angle * 10 - time * 2.4) * 0.5;
        const barLen =
          (3 + Math.abs(harmonic) * (5 + smoothAudio * 28)) * Math.min(power, 1.35);

        const x1 = Math.cos(angle) * waveBaseR;
        const y1 = Math.sin(angle) * waveBaseR;
        const x2 = Math.cos(angle) * (waveBaseR + barLen);
        const y2 = Math.sin(angle) * (waveBaseR + barLen);

        const alpha = 0.25 + (barLen / 38) * 0.65;
        ctx.strokeStyle =
          i % 3 === 0 ? `rgba(${colors.rgb}, ${alpha})` : `rgba(59, 130, 246, ${alpha * 0.85})`;
        ctx.lineWidth = size > 240 ? 2 : 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.restore();

      // 6. Inner luminous arc segments
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(time * (currentState === 'thinking' ? 1.45 : 0.65));
      const midR = baseR * (1.06 + smoothAudio * 0.08);
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 3; i++) {
        const start = (i * Math.PI * 2) / 3;
        const end = start + Math.PI * 0.44;
        const grad = ctx.createLinearGradient(
          Math.cos(start) * midR,
          Math.sin(start) * midR,
          Math.cos(end) * midR,
          Math.sin(end) * midR
        );
        grad.addColorStop(0, `rgba(${colors.rgb}, 0.1)`);
        grad.addColorStop(0.5, colors.primary);
        grad.addColorStop(1, `rgba(37, 99, 235, 0.2)`);
        ctx.strokeStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, midR, start, end);
        ctx.stroke();
      }
      ctx.restore();

      // 7. Orbiting particles
      ctx.save();
      ctx.translate(cx, cy);
      for (const p of particles) {
        const a = p.angle + time * p.speed;
        const r = baseR * p.radiusFactor + Math.sin(time * 2 + p.angle) * 3;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        ctx.fillStyle = `rgba(${colors.rgb}, ${0.28 + smoothAudio * 0.5})`;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 8. Central holographic sphere
      const breathe = 1 + Math.sin(time * 2.2) * 0.035 + smoothAudio * 0.14;
      const sphereR = baseR * 0.86 * breathe;

      // Dark crystalline base sphere
      const sphereGrad = ctx.createRadialGradient(
        cx - sphereR * 0.26,
        cy - sphereR * 0.28,
        sphereR * 0.08,
        cx,
        cy,
        sphereR
      );
      sphereGrad.addColorStop(0, colors.core);
      sphereGrad.addColorStop(0.28, colors.primary);
      sphereGrad.addColorStop(0.68, colors.secondary);
      sphereGrad.addColorStop(1, 'rgba(7, 17, 34, 0.92)');

      ctx.save();
      ctx.shadowColor = colors.primary;
      ctx.shadowBlur = (18 + smoothAudio * 28) * Math.min(power, 1.3);
      ctx.fillStyle = sphereGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, sphereR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Specular glass crescent on core
      ctx.save();
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, sphereR * 0.72, -Math.PI * 0.8, -Math.PI * 0.25);
      ctx.stroke();
      ctx.restore();

      // Crisp inner ring
      ctx.save();
      ctx.strokeStyle = `rgba(224, 242, 254, ${0.42 + smoothAudio * 0.35})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(cx, cy, sphereR * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [size]);

  const wrapperClass =
    'relative inline-flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#030712] transition-transform duration-200';

  if (interactive && onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        style={{ width: size, height: size }}
        className={`${wrapperClass} cursor-pointer hover:scale-[1.02] active:scale-[0.98]`}
      >
        <canvas ref={canvasRef} style={{ width: size, height: size }} className="block" />
      </button>
    );
  }

  return (
    <div
      role="img"
      aria-label={ariaLabel}
      style={{ width: size, height: size }}
      className={wrapperClass}
    >
      <canvas ref={canvasRef} style={{ width: size, height: size }} className="block" />
    </div>
  );
}
