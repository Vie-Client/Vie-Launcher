import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import vieIntroVideo from '../../assets/vie-intro.webm';
import vieDragonLogo from '../../assets/vie-logo.png';
import { DragonIntro3D } from './DragonIntro3D';
import { useI18n } from '../../i18n/I18nContext';

interface LauncherSplashProps {
  appReady: boolean;
  reduceMotion: boolean;
  forceDragonMode?: boolean;
  seekTimeSec?: number | null;
  onDone: () => void;
}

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
  const [introDone, setIntroDone] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [webglError, setWebglError] = useState(false);
  const [progress, setProgress] = useState(18);

  const isSeeking = seekTimeSec !== null && seekTimeSec !== undefined;
  const use3DDragon = !reduceMotion && !forceDragonMode && !webglError;
  const useVideoFallback = !use3DDragon && !reduceMotion && !forceDragonMode && !videoError;
  const showStaticEmblem = !use3DDragon && !useVideoFallback;

  const triggerDone = () => {
    if (isSeeking || doneRef.current) return;
    doneRef.current = true;
    onDone();
  };

  useEffect(() => {
    if (isSeeking) {
      setProgress(Math.round(Math.min(100, Math.max(8, ((seekTimeSec ?? 0) / 9.2) * 100))));
      return;
    }
    const t1 = window.setTimeout(() => setProgress((p) => (p < 72 ? 72 : p)), 1800);
    return () => window.clearTimeout(t1);
  }, [isSeeking, seekTimeSec]);

  useEffect(() => {
    if (!isSeeking && appReady) {
      setProgress(100);
    }
  }, [appReady, isSeeking]);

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

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.34, ease: [0.22, 1, 0.36, 1] }}
      onClick={triggerDone}
      className="fixed inset-0 z-[100] flex cursor-pointer select-none flex-col items-center justify-center bg-[#060609]"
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
      {use3DDragon ? (
        <DragonIntro3D
          seekTimeSec={seekTimeSec}
          onComplete={() => setIntroDone(true)}
          onWebGlError={() => setWebglError(true)}
        />
      ) : useVideoFallback ? (
        <video
          ref={videoRef}
          src={vieIntroVideo}
          autoPlay
          muted
          playsInline
          preload="auto"
          onLoadedMetadata={() => {
            if (videoRef.current) {
              videoRef.current.playbackRate = 1.25;
            }
          }}
          onEnded={() => setIntroDone(true)}
          onError={() => setVideoError(true)}
          className="w-[72%] max-w-[780px] object-contain"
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

      <div className="pointer-events-none absolute bottom-7 left-10 right-10 z-20">
        <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/10">
          <motion.div
            initial={{ width: '18%' }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: isSeeking ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="vie-progress-shimmer h-full rounded-full"
          />
        </div>
        <div className="mt-2.5 flex items-center justify-between text-[11px] text-ink-muted">
          <span>{appReady ? t('splashReady') : t('splashPreparing')}</span>
          <span>{t('splashSkipHint')}</span>
        </div>
      </div>
    </motion.div>
  );
}
