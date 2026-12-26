import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import vieIntroVideo from '../../assets/vie-intro.webm';
import vieDragonLogo from '../../assets/vie-logo.png';
import { useI18n } from '../../i18n/I18nContext';

interface LauncherSplashProps {
  appReady: boolean;
  reduceMotion: boolean;
  forceDragonMode?: boolean;
  onDone: () => void;
}

export function LauncherSplash({
  appReady,
  reduceMotion,
  forceDragonMode = false,
  onDone,
}: LauncherSplashProps) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const doneRef = useRef(false);
  const [videoEnded, setVideoEnded] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [progress, setProgress] = useState(18);

  const showDragonFallback = reduceMotion || videoError || forceDragonMode;

  const triggerDone = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone();
  };

  // Smooth progress rail animation
  useEffect(() => {
    const t1 = window.setTimeout(() => setProgress((p) => (p < 72 ? 72 : p)), 380);
    return () => window.clearTimeout(t1);
  }, []);

  useEffect(() => {
    if (appReady) {
      setProgress(100);
    }
  }, [appReady]);

  // Auto-dismiss for dragon fallback or once video ends & app is ready
  useEffect(() => {
    if (showDragonFallback && appReady) {
      const timer = window.setTimeout(triggerDone, 1100);
      return () => window.clearTimeout(timer);
    }
    if (!showDragonFallback && videoEnded && appReady) {
      triggerDone();
    }
  }, [showDragonFallback, videoEnded, appReady]);

  // Hard safety timeout so splash can never hang
  useEffect(() => {
    const guard = window.setTimeout(triggerDone, 4200);
    return () => window.clearTimeout(guard);
  }, []);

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
  }, []);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
      onClick={triggerDone}
      className="fixed inset-0 z-[100] flex cursor-pointer select-none flex-col items-center justify-center bg-[#000000]"
      style={
        showDragonFallback
          ? {
              background:
                'radial-gradient(circle at 50% 45%, rgba(92,14,16,0.34) 0%, rgba(28,6,7,0.18) 38%, #070304 75%, #050203 100%)',
            }
          : undefined
      }
      role="status"
      aria-label="Vie Launcher loading"
    >
      {showDragonFallback ? (
        <div className="flex flex-col items-center justify-center">
          <img
            src={vieDragonLogo}
            alt="Vie Launcher"
            className={`h-40 w-40 object-contain drop-shadow-[0_14px_34px_rgba(220,38,38,0.28)] ${
              reduceMotion ? '' : 'vie-dragon-breathe'
            }`}
          />
        </div>
      ) : (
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
          onEnded={() => setVideoEnded(true)}
          onError={() => setVideoError(true)}
          className="w-[72%] max-w-[780px] object-contain"
        />
      )}

      <div className="pointer-events-none absolute bottom-7 left-10 right-10">
        <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/10">
          <motion.div
            initial={{ width: '18%' }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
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
