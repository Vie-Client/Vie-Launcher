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

/**
 * Apple visionOS-inspired specular Liquid Glass surface:
 * soft white physical light reflection following cursor + gentle spring micro-depth.
 */
export function InteractiveGlassCard({
  children,
  className = '',
  reduceMotion = false,
  onClick,
  hoverSound = true,
  maxTilt = 1.5,
}: InteractiveGlassCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const [hovered, setHovered] = useState(false);

  const springCfg = { stiffness: 300, damping: 28, mass: 0.5 };
  const sX = useSpring(mx, springCfg);
  const sY = useSpring(my, springCfg);

  const rotateX = useTransform(sY, [0, 1], [maxTilt, -maxTilt]);
  const rotateY = useTransform(sX, [0, 1], [-maxTilt, maxTilt]);
  const specularBg = useTransform(
    [sX, sY],
    ([x, y]: number[]) =>
      `radial-gradient(340px circle at ${(x * 100).toFixed(1)}% ${(y * 100).toFixed(1)}%, rgba(255,255,255,0.06), rgba(255,255,255,0.015) 42%, transparent 70%)`,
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
      whileHover={reduceMotion ? undefined : { y: -1.5 }}
      transition={{ type: 'spring', stiffness: 380, damping: 28 }}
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
              transformPerspective: 1100,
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
            background: specularBg,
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
  strength = 2.6,
  onClick,
  disabled,
  type = 'button',
  ...rest
}: MagneticButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const tx = useMotionValue(0);
  const ty = useMotionValue(0);
  const sx = useSpring(tx, { stiffness: 340, damping: 22, mass: 0.42 });
  const sy = useSpring(ty, { stiffness: 340, damping: 22, mass: 0.42 });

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
      whileTap={reduceMotion || disabled ? undefined : { scale: 0.968 }}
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

/**
 * Apple Activity / macOS Instruments style ring & clean tabular system readout.
 */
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
  const r = 45;
  const circumference = 2 * Math.PI * r;
  const targetOffset = circumference * (1 - clamped / 100);
  const strokeColor = clamped >= 80 ? '#30D158' : clamped >= 55 ? '#D4A94E' : '#DC2626';

  const usedGb = telemetry ? (telemetry.usedRamMb / 1024).toFixed(1) : '--';
  const totalGb = telemetry ? Math.round(telemetry.totalRamMb / 1024) : '--';
  const cpuPct = telemetry ? Math.round(telemetry.cpuLoadPct) : 0;
  const timerMs = telemetry && telemetry.timerResUs > 0 ? (telemetry.timerResUs / 1000).toFixed(2) : '--';

  const sparkPts = (() => {
    const vals = history.length >= 2 ? history : [cpuPct || 10, cpuPct || 10];
    const w = 160;
    const h = 30;
    return vals
      .map((v, i) => {
        const x = (i / Math.max(1, vals.length - 1)) * w;
        const y = h - (Math.max(0, Math.min(100, v)) / 100) * (h - 4) - 2;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  })();

  return (
    <div className="relative z-20 flex flex-wrap items-center gap-5">
      <div className="relative h-[112px] w-[112px] shrink-0">
        <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
          <circle
            cx="56"
            cy="56"
            r={r}
            fill="none"
            stroke="rgba(255,255,255,0.07)"
            strokeWidth="7.5"
          />
          <motion.circle
            cx="56"
            cy="56"
            r={r}
            fill="none"
            stroke={strokeColor}
            strokeWidth="7.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: targetOffset }}
            transition={{ type: 'spring', stiffness: 120, damping: 22 }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-[25px] font-bold leading-none tracking-tight text-ink-primary">
            {clamped}
          </span>
          <span className="mt-1 text-[10px] font-medium text-ink-muted">
            {labelScore}
          </span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <div className="grid grid-cols-3 gap-2">
          <div className="panel-inset rounded-lg px-3 py-2">
            <div className="text-[10.5px] text-ink-muted">{labelCpu}</div>
            <div className="mt-0.5 font-mono text-[14px] font-semibold text-ink-primary">{cpuPct}%</div>
          </div>
          <div className="panel-inset rounded-lg px-3 py-2">
            <div className="text-[10.5px] text-ink-muted">{labelRam}</div>
            <div className="mt-0.5 font-mono text-[13.5px] font-semibold text-ink-primary">
              {usedGb}/{totalGb} GB
            </div>
          </div>
          <div className="panel-inset rounded-lg px-3 py-2">
            <div className="text-[10.5px] text-ink-muted">{labelTimer}</div>
            <div className="mt-0.5 font-mono text-[13.5px] font-semibold text-ink-primary">
              {timerMs === '--' ? '--' : `${timerMs} ms`}
            </div>
          </div>
        </div>
        <div className="panel-inset flex items-center justify-between gap-3 rounded-lg px-3 py-1.5">
          <span className="text-[10.5px] font-medium text-ink-muted">{labelCpu}</span>
          <svg viewBox="0 0 160 30" className="h-[24px] w-[160px] overflow-visible">
            <polyline
              fill="none"
              stroke="rgba(255,255,255,0.55)"
              strokeWidth="1.75"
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
