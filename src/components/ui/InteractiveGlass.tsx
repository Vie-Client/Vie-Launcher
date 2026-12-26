import React, { useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { soundEngine } from '../../audio/soundEngine';
import type { LiveTelemetry } from '@shared/types';

interface InteractiveGlassCardProps {
  children: React.ReactNode;
  className?: string;
  reduceMotion?: boolean;
  onClick?: () => void;
  hoverSound?: boolean;
  maxTilt?: number;
}

export function InteractiveGlassCard({
  children,
  className = '',
  reduceMotion = false,
  onClick,
  hoverSound = true,
  maxTilt = 2.8,
}: InteractiveGlassCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const [hovered, setHovered] = useState(false);

  const springCfg = { stiffness: 260, damping: 24, mass: 0.55 };
  const sX = useSpring(mx, springCfg);
  const sY = useSpring(my, springCfg);

  const rotateX = useTransform(sY, [0, 1], [maxTilt, -maxTilt]);
  const rotateY = useTransform(sX, [0, 1], [-maxTilt, maxTilt]);
  const glowBg = useTransform(
    [sX, sY],
    ([x, y]: number[]) =>
      `radial-gradient(360px circle at ${(x * 100).toFixed(1)}% ${(y * 100).toFixed(1)}%, rgba(255,255,255,0.065), rgba(212,169,78,0.03) 40%, transparent 72%)`,
  );

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduceMotion || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    mx.set(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
    my.set(Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)));
  };

  const handleEnter = () => {
    setHovered(true);
    if (hoverSound) soundEngine.playHover();
  };

  const handleLeave = () => {
    setHovered(false);
    mx.set(0.5);
    my.set(0.5);
  };

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMove}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      onClick={() => {
        if (onClick) {
          soundEngine.playClick();
          onClick();
        }
      }}
      style={
        reduceMotion
          ? undefined
          : {
              rotateX,
              rotateY,
              transformPerspective: 920,
              transformStyle: 'preserve-3d',
            }
      }
      className={`relative overflow-hidden ${className}`}
    >
      {!reduceMotion && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-200"
          style={{
            opacity: hovered ? 1 : 0,
            background: glowBg,
          }}
        />
      )}
      {children}
    </motion.div>
  );
}

interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  reduceMotion?: boolean;
  soundType?: 'click' | 'boost' | 'launch' | 'none';
  strength?: number;
}

export function MagneticButton({
  children,
  className = '',
  reduceMotion = false,
  soundType = 'click',
  strength = 3.5,
  onClick,
  disabled,
  type = 'button',
  ...rest
}: MagneticButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const tx = useMotionValue(0);
  const ty = useMotionValue(0);
  const sx = useSpring(tx, { stiffness: 320, damping: 20, mass: 0.45 });
  const sy = useSpring(ty, { stiffness: 320, damping: 20, mass: 0.45 });

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (reduceMotion || disabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const rx = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const ry = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    tx.set(Math.max(-1, Math.min(1, rx)) * strength);
    ty.set(Math.max(-1, Math.min(1, ry)) * strength);
  };

  const handleLeave = () => {
    tx.set(0);
    ty.set(0);
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (soundType === 'boost') soundEngine.playBoostEngage();
    else if (soundType === 'launch') soundEngine.playLaunchIgnite();
    else if (soundType === 'click') soundEngine.playClick();
    onClick?.(e);
  };

  return (
    <motion.button
      ref={ref}
      type={type}
      disabled={disabled}
      onMouseMove={handleMove}
      onMouseEnter={() => !disabled && soundEngine.playHover()}
      onMouseLeave={handleLeave}
      whileTap={reduceMotion || disabled ? undefined : { scale: 0.965 }}
      style={reduceMotion ? undefined : { x: sx, y: sy }}
      onClick={handleClick}
      className={className}
      {...(rest as Record<string, unknown>)}
    >
      {children}
    </motion.button>
  );
}

interface PerformanceDialProps {
  score: number;
  telemetry: LiveTelemetry | null;
  history: number[];
  labelScore: string;
  labelCpu: string;
  labelRam: string;
  labelTimer: string;
}

export function PerformanceDial({
  score,
  telemetry,
  history,
  labelScore,
  labelCpu,
  labelRam,
  labelTimer,
}: PerformanceDialProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const r = 46;
  const circumference = 2 * Math.PI * r;
  const targetOffset = circumference * (1 - clamped / 100);
  const strokeColor = clamped >= 80 ? '#10B981' : clamped >= 55 ? '#D4A94E' : '#D92626';

  const usedGb = telemetry ? (telemetry.usedRamMb / 1024).toFixed(1) : '--';
  const totalGb = telemetry ? Math.round(telemetry.totalRamMb / 1024) : '--';
  const cpuPct = telemetry ? Math.round(telemetry.cpuLoadPct) : 0;
  const timerMs = telemetry && telemetry.timerResUs > 0 ? (telemetry.timerResUs / 1000).toFixed(2) : '--';

  const sparkPts = (() => {
    const vals = history.length >= 2 ? history : [cpuPct || 12, cpuPct || 12];
    const w = 160;
    const h = 34;
    return vals
      .map((v, i) => {
        const x = (i / Math.max(1, vals.length - 1)) * w;
        const y = h - (Math.max(0, Math.min(100, v)) / 100) * (h - 4) - 2;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  })();

  return (
    <div className="flex flex-wrap items-center gap-5">
      {/* Precision radial gauge */}
      <div className="relative h-[116px] w-[116px] shrink-0">
        <svg viewBox="0 0 116 116" className="h-full w-full -rotate-90">
          <circle
            cx="58"
            cy="58"
            r={r}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="8"
          />
          <motion.circle
            cx="58"
            cy="58"
            r={r}
            fill="none"
            stroke={strokeColor}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: targetOffset }}
            transition={{ type: 'spring', stiffness: 120, damping: 20 }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-[26px] font-bold leading-none text-ink-primary">{clamped}</span>
          <span className="mt-1 text-[9.5px] font-medium uppercase tracking-wider text-ink-muted">
            {labelScore}
          </span>
        </div>
      </div>

      {/* Live C11 hardware metrics + sparkline */}
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="grid grid-cols-3 gap-2.5">
          <div className="panel-inset rounded-lg px-3 py-2">
            <div className="text-[10px] text-ink-muted">{labelCpu}</div>
            <div className="font-mono text-[15px] font-bold text-ink-primary">{cpuPct}%</div>
          </div>
          <div className="panel-inset rounded-lg px-3 py-2">
            <div className="text-[10px] text-ink-muted">{labelRam}</div>
            <div className="font-mono text-[13.5px] font-bold text-ink-primary">
              {usedGb}/{totalGb}G
            </div>
          </div>
          <div className="panel-inset rounded-lg px-3 py-2">
            <div className="text-[10px] text-ink-muted">{labelTimer}</div>
            <div className="font-mono text-[13.5px] font-bold text-bronze-bright">
              {timerMs === '--' ? '--' : `${timerMs}ms`}
            </div>
          </div>
        </div>
        <div className="panel-inset flex items-center justify-between gap-3 rounded-lg px-3 py-1.5">
          <span className="text-[10px] font-medium text-ink-muted">CPU Live</span>
          <svg viewBox="0 0 160 34" className="h-[26px] w-[160px] overflow-visible">
            <polyline
              fill="none"
              stroke={strokeColor}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={sparkPts}
            />
          </svg>
        </div>
      </div>
    </div>
  );
}
