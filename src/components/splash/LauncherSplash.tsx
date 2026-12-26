import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import vieDragonCinemaVideo from '../../assets/vie-dragon-cinema.webm';
import vieDragonLogo from '../../assets/vie-logo.png';
import { soundEngine } from '../../audio/soundEngine';
import { DragonIntro3D } from './DragonIntro3D';
import { useI18n } from '../../i18n/I18nContext';

interface LauncherSplashProps {
  appReady: boolean;
  reduceMotion: boolean;
  forceDragonMode?: boolean;
  seekTimeSec?: number | null;
  onDone: () => void;
}

const CINEMA_DURATION_SEC = 8.8;

export function LauncherSplash({
  appReady,
  reduceMotion,
  forceDragonMode = false,
  seekTimeSec = null,
  onDone,
}: LauncherSplashProps) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const doneRef = useRef(false);
  const phaseTriggeredRef = useRef<{ ascend: boolean; stop: boolean; orbit: boolean }>({
    ascend: false,
    stop: false,
    orbit: false,
  });

  const [introDone, setIntroDone] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [webglError, setWebglError] = useState(false);
  const [progress, setProgress] = useState(12);

  const isSeeking = seekTimeSec !== null && seekTimeSec !== undefined;
  const useCinemaVideo = !reduceMotion && !forceDragonMode && !videoError;
  const use3DFallback = !useCinemaVideo && !reduceMotion && !forceDragonMode && !webglError;
  const showStaticEmblem = !useCinemaVideo && !use3DFallback;

  const triggerDone = () => {
    if (isSeeking || doneRef.current) return;
    doneRef.current = true;
    onDone();
  };

  // Deterministic seek capture hook for automated visual verification (--vie-capture-dir)
  useEffect(() => {
    if (!useCinemaVideo || !isSeeking) return;
    setVideoReady(false);
    const v = videoRef.current;
    if (!v) return;

    const applySeek = () => {
      v.pause();
      const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : CINEMA_DURATION_SEC;
      const target = Math.max(0, Math.min(dur - 0.04, seekTimeSec ?? 0));
      if (Math.abs(v.currentTime - target) < 0.02 && v.readyState >= 2) {
        setVideoReady(true);
      } else {
        v.currentTime = target;
      }
    };

    if (v.readyState >= 1) {
      applySeek();
    } else {
      v.addEventListener('loadedmetadata', applySeek, { once: true });
      return () => v.removeEventListener('loadedmetadata', applySeek);
    }
  }, [useCinemaVideo, isSeeking, seekTimeSec]);

  useEffect(() => {
    if (isSeeking) {
      setProgress(Math.round(Math.min(100, Math.max(8, ((seekTimeSec ?? 0) / CINEMA_DURATION_SEC) * 100))));
      return;
    }
    if (!useCinemaVideo) {
      const t1 = window.setTimeout(() => setProgress((p) => (p < 72 ? 72 : p)), 1800);
      return () => window.clearTimeout(t1);
    }
  }, [isSeeking, seekTimeSec, useCinemaVideo]);

  useEffect(() => {
    if (!isSeeking && appReady && (showStaticEmblem || introDone)) {
      setProgress(100);
    }
  }, [appReady, isSeeking, showStaticEmblem, introDone]);

  useEffect(() => {
    if (isSeeking) return;
    if (showStaticEmblem && appReady) {
      const timer = window.setTimeout(triggerDone, 1100);
      return () => window.clearTimeout(timer);
    }
    if (!showStaticEmblem && introDone && appReady) {
      triggerDone();
    }
  }, [isSeeking, showStaticEmblem, introDone, appReady]);

  // Hard safety timeout so splash can never hang (suspended during deterministic seek capture)
  useEffect(() => {
    if (isSeeking) return;
    const guard = window.setTimeout(triggerDone, 11400);
    return () => window.clearTimeout(guard);
  }, [isSeeking]);

  // Skip via Escape, Space, or Enter
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        triggerDone();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSeeking]);

  const handleVideoTimeUpdate = () => {
    const v = videoRef.current;
    if (!v || isSeeking) return;
    const cur = v.currentTime;
    const phases = phaseTriggeredRef.current;
    if (cur >= 0.08 && !phases.ascend) {
      phases.ascend = true;
      soundEngine.playDragonIntroPhase('ascend');
    }
    if (cur >= 4.75 && !phases.stop) {
      phases.stop = true;
      soundEngine.playDragonIntroPhase('stop');
    }
    if (cur >= 5.95 && !phases.orbit) {
      phases.orbit = true;
      soundEngine.playDragonIntroPhase('orbit');
    }
    const pct = Math.round(Math.min(98, Math.max(12, (cur / CINEMA_DURATION_SEC) * 100)));
    setProgress((prev) => (pct > prev ? pct : prev));
  };

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.34, ease: [0.22, 1, 0.36, 1] }}
      onClick={triggerDone}
      className="fixed inset-0 z-[100] flex cursor-pointer select-none flex-col items-center justify-center overflow-hidden bg-[#020307]"
      style={
        showStaticEmblem
          ? {
              background:
                'radial-gradient(circle at 50% 45%, rgba(92,14,16,0.34) 0%, rgba(28,6,7,0.18) 38%, #070304 75%, #050203 100%)',
            }
          : undefined
      }
      role="status"
      aria-label="Vie Launcher loading"
    >
      {useCinemaVideo ? (
        <video
          ref={videoRef}
          src={vieDragonCinemaVideo}
          autoPlay={!isSeeking}
          muted
          playsInline
          preload="auto"
          data-dragon-loaded={videoReady ? 'true' : 'false'}
          onLoadedData={() => {
            if (!isSeeking) {
              setVideoReady(true);
            }
          }}
          onSeeked={() => {
            if (isSeeking) {
              setVideoReady(true);
            }
          }}
          onTimeUpdate={handleVideoTimeUpdate}
          onEnded={() => {
            setProgress(100);
            setIntroDone(true);
          }}
          onError={() => setVideoError(true)}
          className="h-full w-full -translate-y-5 object-cover"
        />
      ) : use3DFallback ? (
        <DragonIntro3D
          seekTimeSec={seekTimeSec}
          onComplete={() => setIntroDone(true)}
          onWebGlError={() => setWebglError(true)}
        />
      ) : (
        <div className="flex flex-col items-center justify-center">
          <img
            src={vieDragonLogo}
            alt="Vie Launcher"
            className={`h-40 w-40 object-contain drop-shadow-[0_14px_34px_rgba(220,38,38,0.28)] ${
              reduceMotion ? '' : 'vie-dragon-breathe'
            }`}
          />
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#020307] via-[#020307]/80 to-transparent px-10 pb-3.5 pt-7">
        <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/10">
          <motion.div
            initial={{ width: '12%' }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: isSeeking ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="vie-progress-shimmer h-full rounded-full"
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] text-ink-muted">
          <span>{appReady ? t('splashReady') : t('splashPreparing')}</span>
          <span>{t('splashSkipHint')}</span>
        </div>
      </div>
    </motion.div>
  );
}
