import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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

const INTRO_SETTLE_SEC = 5.35;
const LOOP_START_SEC = 6.0;
const LOOP_END_SEC = 9.95;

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

  const [floatingMode, setFloatingMode] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [webglError, setWebglError] = useState(false);
  const [progress, setProgress] = useState(12);

  const isSeeking = seekTimeSec !== null && seekTimeSec !== undefined;
  const useCinemaVideo = !reduceMotion && !forceDragonMode && !videoError;
  const use3DFallback = !useCinemaVideo && !reduceMotion && !forceDragonMode && !webglError;
  const showStaticEmblem = !useCinemaVideo && !use3DFallback;

  const triggerContinue = () => {
    if (isSeeking || doneRef.current) return;
    doneRef.current = true;
    soundEngine.playModalOpen();
    onDone();
  };

  // Deterministic seek capture hook for automated visual verification (--vie-capture-dir)
  useEffect(() => {
    if (!useCinemaVideo || !isSeeking) return;
    setVideoReady(false);
    const targetSec = seekTimeSec ?? 0;
    setFloatingMode(targetSec >= INTRO_SETTLE_SEC);
    const v = videoRef.current;
    if (!v) return;

    const applySeek = () => {
      v.pause();
      const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 10.0;
      const target = Math.max(0, Math.min(dur - 0.04, targetSec));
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
      setProgress(Math.round(Math.min(100, Math.max(10, ((seekTimeSec ?? 0) / INTRO_SETTLE_SEC) * 100))));
      return;
    }
    if (showStaticEmblem) {
      setProgress(appReady ? 100 : 65);
      if (appReady) setFloatingMode(true);
    }
  }, [isSeeking, seekTimeSec, showStaticEmblem, appReady]);

  // Continue / skip via Escape, Space, or Enter
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        triggerContinue();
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

    if (cur >= 0.06 && !phases.ascend) {
      phases.ascend = true;
      soundEngine.playDragonIntroPhase('ascend');
    }
    if (cur >= 4.15 && !phases.stop) {
      phases.stop = true;
      soundEngine.playDragonIntroPhase('stop');
    }
    if (cur >= INTRO_SETTLE_SEC && !phases.orbit) {
      phases.orbit = true;
      soundEngine.playDragonIntroPhase('orbit');
      setFloatingMode(true);
      setProgress(100);
    }

    if (cur < INTRO_SETTLE_SEC) {
      const pct = Math.round(Math.min(99, Math.max(12, (cur / INTRO_SETTLE_SEC) * 100)));
      setProgress((prev) => (pct > prev ? pct : prev));
    }

    // Seamless infinite floating loop [6.00s .. 10.00s] while waiting for user click!
    if (cur >= LOOP_END_SEC) {
      v.currentTime = LOOP_START_SEC;
      void v.play().catch(() => undefined);
    }
  };

  const handleVideoEnded = () => {
    if (isSeeking) return;
    setFloatingMode(true);
    setProgress(100);
    const v = videoRef.current;
    if (v) {
      v.currentTime = LOOP_START_SEC;
      void v.play().catch(() => undefined);
    }
  };

  const showClickPrompt = floatingMode && (appReady || isSeeking);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: reduceMotion ? 1 : 1.02 }}
      transition={{ duration: reduceMotion ? 0 : 0.38, ease: [0.22, 1, 0.36, 1] }}
      onClick={triggerContinue}
      className="fixed inset-0 z-[100] flex cursor-pointer select-none flex-col items-center justify-center overflow-hidden bg-[#020307]"
      style={
        showStaticEmblem
          ? {
              background:
                'radial-gradient(circle at 50% 45%, rgba(92,14,16,0.34) 0%, rgba(28,6,7,0.18) 38%, #070304 75%, #050203 100%)',
            }
          : undefined
      }
      role="button"
      tabIndex={0}
      aria-label={t('splashClickContinue')}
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
          onEnded={handleVideoEnded}
          onError={() => setVideoError(true)}
          className="h-full w-full -translate-y-5 object-cover"
        />
      ) : use3DFallback ? (
        <DragonIntro3D
          seekTimeSec={seekTimeSec}
          onComplete={() => {
            setFloatingMode(true);
            setProgress(100);
          }}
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

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#020307] via-[#020307]/85 to-transparent px-10 pb-4 pt-8">
        <AnimatePresence mode="wait">
          {showClickPrompt ? (
            <motion.div
              key="click-continue"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center justify-center gap-4 py-1"
            >
              <span className="h-[1px] w-12 bg-gradient-to-r from-transparent to-[#C89B4B]/60" />
              <motion.span
                animate={reduceMotion || isSeeking ? { opacity: 0.92 } : { opacity: [0.52, 1, 0.52] }}
                transition={
                  reduceMotion || isSeeking
                    ? { duration: 0 }
                    : { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }
                }
                className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#EAD6A3]"
              >
                {t('splashClickContinue')}
              </motion.span>
              <span className="h-[1px] w-12 bg-gradient-to-l from-transparent to-[#C89B4B]/60" />
            </motion.div>
          ) : (
            <motion.div
              key="loading-bar"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
            >
              <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/10">
                <motion.div
                  initial={{ width: '12%' }}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: isSeeking ? 0 : 0.25, ease: [0.22, 1, 0.36, 1] }}
                  className="vie-progress-shimmer h-full rounded-full"
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-ink-muted">
                <span>{appReady ? t('splashReady') : t('splashPreparing')}</span>
                <span>{t('splashSkipHint')}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
