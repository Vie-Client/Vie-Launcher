import React from 'react';
import { motion } from 'framer-motion';
import type { LaunchProgress } from '@shared/types';
import vieDragonLogo from '../../assets/vie-logo.png';
import { useI18n } from '../../i18n/I18nContext';

interface LaunchLoadingOverlayProps {
  instanceName: string;
  progress: LaunchProgress;
  reduceMotion: boolean;
  onMinimize: () => void;
  onCancel: () => void;
}

export function LaunchLoadingOverlay({
  instanceName,
  progress,
  reduceMotion,
  onMinimize,
  onCancel,
}: LaunchLoadingOverlayProps) {
  const { t } = useI18n();

  const stageLabel = (() => {
    switch (progress.stage) {
      case 'auth':
        return t('launchStageAccount');
      case 'java':
        return t('launchStageRuntime');
      case 'manifest':
      case 'libraries':
      case 'assets':
        return t('launchStageSync');
      case 'natives':
      case 'launching':
      default:
        return t('launchStageStart');
    }
  })();

  const percent = Math.max(0, Math.min(100, Math.round(progress.percent)));

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduceMotion ? undefined : { opacity: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="absolute inset-0 z-40 flex flex-col items-center justify-center px-6 backdrop-blur-2xl"
      style={{
        background:
          'radial-gradient(circle at 50% 44%, rgba(28,28,36,0.88) 0%, rgba(12,12,17,0.93) 55%, rgba(8,8,12,0.97) 100%)',
      }}
      role="status"
      aria-live="polite"
    >
      <motion.div
        initial={reduceMotion ? false : { scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className="panel flex w-full max-w-sm flex-col items-center rounded-3xl px-8 py-7"
      >
        <img
          src={vieDragonLogo}
          alt="Vie Client"
          className={`h-24 w-24 object-contain drop-shadow-[0_10px_24px_rgba(0,0,0,0.55)] ${
            reduceMotion ? '' : 'vie-dragon-breathe'
          }`}
        />

        <div className="mt-4 text-center">
          <h2 className="text-[17px] font-bold tracking-tight text-ink-primary">{instanceName}</h2>
          <p className="mt-1 text-[12px] text-ink-secondary">{stageLabel}</p>
        </div>

        <div className="mt-5 w-full">
          <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/10">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${percent}%` }}
              transition={{ duration: 0.26, ease: 'easeOut' }}
              className="vie-progress-shimmer h-full rounded-full"
            />
          </div>
          <div className="mt-1.5 text-right font-mono text-[11px] text-ink-secondary">{percent}%</div>
        </div>

        <div className="mt-5 flex items-center gap-2.5">
          <button
            onClick={onMinimize}
            className="h-8 rounded-xl border border-white/[0.12] bg-white/[0.06] px-4 text-[12px] font-medium text-ink-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors hover:bg-white/[0.12]"
          >
            {t('launchHideBg')}
          </button>
          <button
            onClick={onCancel}
            className="h-8 rounded-xl border border-white/[0.08] bg-black/30 px-4 text-[12px] font-medium text-ink-secondary transition-colors hover:border-crimson/45 hover:bg-crimson-soft hover:text-[#FCA5A5]"
          >
            {t('cancelBtn')}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
