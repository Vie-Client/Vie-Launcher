import React, { useEffect, useRef } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
} from 'framer-motion';
import sceneSunset from '../../assets/mc-scene-sunset.jpg';
import sceneNight from '../../assets/mc-scene-night.jpg';
import sceneCherry from '../../assets/mc-scene-cherry.jpg';
import sceneDawn from '../../assets/mc-scene-dawn.jpg';

export type WorldSceneId = 'sunset' | 'night' | 'cherry' | 'dawn';

export const SHADER_SCENES: Record<WorldSceneId, string> = {
  sunset: sceneSunset,
  night: sceneNight,
  cherry: sceneCherry,
  dawn: sceneDawn,
};

interface MinecraftShaderBannerProps {
  sceneId: WorldSceneId;
  paused?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  hue: string;
  square: boolean;
}

function makeParticles(sceneId: WorldSceneId, w: number, h: number): Particle[] {
  const count = sceneId === 'cherry' ? 38 : sceneId === 'night' ? 34 : 28;
  const list: Particle[] = [];

  for (let i = 0; i < count; i++) {
    const r = Math.random();
    if (sceneId === 'cherry') {
      list.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: -14 - Math.random() * 18,
        vy: 16 + Math.random() * 24,
        size: 3 + Math.floor(Math.random() * 3),
        alpha: 0.45 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
        hue: r > 0.45 ? '#F9A8D4' : '#FBCFE8',
        square: true,
      });
    } else if (sceneId === 'night') {
      const isStar = i < 14;
      list.push({
        x: Math.random() * w,
        y: isStar ? Math.random() * h * 0.48 : h * 0.35 + Math.random() * h * 0.6,
        vx: isStar ? 0 : (Math.random() - 0.5) * 14,
        vy: isStar ? 0 : -4 - Math.random() * 8,
        size: isStar ? 2 : 2.5 + Math.random() * 2,
        alpha: isStar ? 0.35 + Math.random() * 0.55 : 0.4 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        hue: isStar ? '#E0F2FE' : '#FDE68A',
        square: isStar,
      });
    } else if (sceneId === 'dawn') {
      list.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: 6 + Math.random() * 10,
        vy: -6 - Math.random() * 10,
        size: 2 + Math.random() * 2.5,
        alpha: 0.25 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
        hue: r > 0.5 ? '#FCA5A5' : '#FDE68A',
        square: false,
      });
    } else {
      // sunset golden sun motes
      list.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: 4 + Math.random() * 9,
        vy: -5 - Math.random() * 9,
        size: 2 + Math.random() * 2.5,
        alpha: 0.28 + Math.random() * 0.48,
        phase: Math.random() * Math.PI * 2,
        hue: r > 0.4 ? '#FCD34D' : '#FDBA74',
        square: false,
      });
    }
  }
  return list;
}

/**
 * Real in-game Minecraft shader screenshot banner (Mellow & Miniature Shader, MIT)
 * enhanced with smooth crossfade, slow Ken Burns drift, damped mouse parallax,
 * and lightweight atmospheric particles that auto-pause when hidden or in-game.
 */
export function MinecraftShaderBanner({
  sceneId,
  paused = false,
}: MinecraftShaderBannerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<WorldSceneId>(sceneId);
  const pausedRef = useRef<boolean>(paused);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const parallaxX = useSpring(rawX, { stiffness: 120, damping: 24, mass: 0.6 });
  const parallaxY = useSpring(rawY, { stiffness: 120, damping: 24, mass: 0.6 });

  useEffect(() => {
    sceneRef.current = sceneId;
  }, [sceneId]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  // Damped mouse parallax across window
  useEffect(() => {
    if (paused) {
      rawX.set(0);
      rawY.set(0);
      return;
    }
    const onMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      rawX.set(-nx * 10);
      rawY.set(-ny * 6);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [paused, rawX, rawY]);

  // Lightweight 2D atmospheric particle overlay synced to container size
  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = host.clientWidth || 1000;
    let h = host.clientHeight || 300;
    const syncSize = () => {
      w = Math.max(1, host.clientWidth || 1000);
      h = Math.max(1, host.clientHeight || 300);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(host);

    let particles = makeParticles(sceneRef.current, w, h);
    let lastScene = sceneRef.current;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let disposed = false;

    const draw = (dt: number) => {
      if (lastScene !== sceneRef.current) {
        lastScene = sceneRef.current;
        particles = makeParticles(lastScene, w, h);
      }
      elapsed += dt;
      ctx.clearRect(0, 0, w, h);

      for (const p of particles) {
        p.x += p.vx * dt + (lastScene === 'cherry' ? Math.sin(elapsed * 1.4 + p.phase) * 10 * dt : Math.sin(elapsed * 0.9 + p.phase) * 4 * dt);
        p.y += p.vy * dt;

        if (p.x < -12) p.x = w + 10;
        if (p.x > w + 12) p.x = -10;
        if (p.y < -12) p.y = h + 10;
        if (p.y > h + 12) p.y = -10;

        const twinkle =
          lastScene === 'night'
            ? 0.45 + 0.55 * Math.sin(elapsed * 2.1 + p.phase)
            : 0.72 + 0.28 * Math.sin(elapsed * 1.6 + p.phase);

        ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha * twinkle));
        ctx.fillStyle = p.hue;

        if (p.square) {
          ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;
      if (!pausedRef.current && !document.hidden) {
        draw(dt);
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const onVis = () => {
      if (disposed) return;
      if (pausedRef.current || document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', onVis);
    // Paint an immediate crisp frame
    draw(0.016);
    if (!pausedRef.current && !document.hidden) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVis);
      ro.disconnect();
    };
  }, [paused, sceneId]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#0A0A0D]"
    >
      {/* Parallax wrapper oversized slightly so drifting image never reveals edges */}
      <motion.div
        style={{ x: parallaxX, y: parallaxY }}
        className="absolute -inset-4"
      >
        <AnimatePresence mode="sync">
          <motion.img
            key={sceneId}
            src={SHADER_SCENES[sceneId]}
            alt=""
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: paused ? 0 : 0.65, ease: [0.22, 1, 0.36, 1] }}
            className={`absolute inset-0 h-full w-full select-none object-cover object-center ${
              paused ? 'vie-ken-burns vie-paused' : 'vie-ken-burns'
            }`}
            draggable={false}
          />
        </AnimatePresence>
      </motion.div>

      {/* Lightweight live biome particle overlay */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
    </div>
  );
}
